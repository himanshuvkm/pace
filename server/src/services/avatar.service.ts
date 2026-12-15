import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { usersCollection } from '../db';
import { sanitizeUser, type UserProfile } from './auth.service';

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp']);

function createHttpError(message: string, status: number): Error & { status: number } {
  const error = new Error(message) as Error & { status: number };
  error.status = status;
  return error;
}

export function getUploadsRoot(): string {
  return process.env.UPLOAD_DIR?.trim()
    ? path.resolve(process.env.UPLOAD_DIR.trim())
    : path.resolve(process.cwd(), 'uploads');
}

export function decodeBase64Image(rawBase64: string): Buffer {
  const cleaned = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  if (!cleaned) {
    throw createHttpError('Image payload is empty', 400);
  }
  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0) {
    throw createHttpError('Invalid base64 image payload', 400);
  }
  return buffer;
}

export async function uploadUserAvatar(
  userId: string,
  buffer: Buffer
): Promise<{ user: UserProfile; avatar_url: string; avatar_thumbnail_url: string }> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw createHttpError('Avatar image file is required', 400);
  }

  if (buffer.length > MAX_AVATAR_BYTES) {
    throw createHttpError('Avatar image must be 5 MB or smaller', 400);
  }

  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    throw createHttpError('Invalid or corrupted image file', 400);
  }

  if (!metadata.format || !ALLOWED_IMAGE_FORMATS.has(metadata.format)) {
    throw createHttpError('Only JPEG, PNG, and WebP images are supported', 400);
  }

  const avatarsDir = path.join(getUploadsRoot(), 'avatars');
  await fs.mkdir(avatarsDir, { recursive: true });

  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  const stamp = Date.now();
  const mainFilename = `${safeId}-${stamp}.jpg`;
  const thumbFilename = `${safeId}-${stamp}-thumb.jpg`;

  const mainPath = path.join(avatarsDir, mainFilename);
  const thumbPath = path.join(avatarsDir, thumbFilename);

  await Promise.all([
    sharp(buffer)
      .rotate()
      .resize(512, 512, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 85, mozjpeg: true })
      .toFile(mainPath),
    sharp(buffer)
      .rotate()
      .resize(128, 128, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 80, mozjpeg: true })
      .toFile(thumbPath),
  ]);

  const avatarUrl = `/uploads/avatars/${mainFilename}`;
  const thumbUrl = `/uploads/avatars/${thumbFilename}`;

  const updated = await usersCollection().findOneAndUpdate(
    { id: userId },
    {
      $set: {
        avatar_url: avatarUrl,
        avatar_thumbnail_url: thumbUrl,
        updated_at: new Date(),
      },
    },
    { returnDocument: 'after', projection: { _id: 0 } }
  );

  if (!updated) {
    await Promise.all([fs.unlink(mainPath).catch(() => {}), fs.unlink(thumbPath).catch(() => {})]);
    throw createHttpError('User not found', 404);
  }

  return {
    user: sanitizeUser(updated),
    avatar_url: avatarUrl,
    avatar_thumbnail_url: thumbUrl,
  };
}

export async function removeUserAvatar(userId: string): Promise<UserProfile> {
  const updated = await usersCollection().findOneAndUpdate(
    { id: userId },
    {
      $set: {
        avatar_url: null,
        avatar_thumbnail_url: null,
        updated_at: new Date(),
      },
    },
    { returnDocument: 'after', projection: { _id: 0 } }
  );

  if (!updated) {
    throw createHttpError('User not found', 404);
  }

  return sanitizeUser(updated);
}
