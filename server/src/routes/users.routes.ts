import { checkContact } from '../services/blocks.service';
import express, { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { getPublicRunnerProfile, updateUserProfile, updateUserPushToken } from '../services/users.service';
import { disconnectStrava, syncStravaActivities } from '../services/strava.service';
import {
  decodeBase64Image,
  MAX_AVATAR_BYTES,
  removeUserAvatar,
  uploadUserAvatar,
} from '../services/avatar.service';
import { validateBody } from '../middleware/validate.middleware';
import { pushTokenSchema, stravaSyncSchema, updateProfileSchema } from '../schemas/api.schemas';

export const usersRouter = Router();
export const avatarRouter = Router();

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_BYTES },
});

function handleAvatarMultipart(req: Request, res: Response, next: NextFunction) {
  if (req.is('multipart/form-data')) {
    avatarUpload.single('avatar')(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'Avatar image exceeds 5 MB size limit' });
        return;
      }
      if (err) {
        res.status(400).json({ error: (err as Error).message || 'Invalid multipart upload' });
        return;
      }
      next();
    });
    return;
  }
  next();
}

avatarRouter.post(
  '/avatar',
  requireAuth,
  express.json({ limit: '8mb' }),
  handleAvatarMultipart,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      let imageBuffer: Buffer;
      if (req.file?.buffer) {
        imageBuffer = req.file.buffer;
      } else if (typeof req.body?.image_base64 === 'string') {
        imageBuffer = decodeBase64Image(req.body.image_base64);
      } else {
        res.status(400).json({ error: 'Provide an avatar file or image_base64 payload' });
        return;
      }

      const result = await uploadUserAvatar(req.userId!, imageBuffer);
      res.status(200).json(result);
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not upload avatar' });
    }
  }
);

usersRouter.delete('/avatar', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = await removeUserAvatar(req.userId!);
    res.status(200).json({ user });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not remove avatar' });
  }
});

usersRouter.post(
  '/strava/sync',
  requireAuth,
  validateBody(stravaSyncSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = await syncStravaActivities(req.userId!, req.body);
      res.status(200).json(result);
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not sync Strava activities' });
    }
  }
);

usersRouter.delete('/strava', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = await disconnectStrava(req.userId!);
    res.status(200).json({ user });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not disconnect Strava' });
  }
});

usersRouter.post(
  '/push-token',
  requireAuth,
  validateBody(pushTokenSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    const { push_token } = req.body;
    try {
      const user = await updateUserPushToken(req.userId!, push_token);
      res.status(200).json({ success: true, user });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not update push token' });
    }
  }
);

usersRouter.patch(
  '/profile',
  requireAuth,
  validateBody(updateProfileSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = await updateUserProfile(req.userId!, req.body);
      res.status(200).json({ user });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not update profile' });
    }
  }
);

usersRouter.get('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await checkContact(req.userId!, userId);
    const runner = await getPublicRunnerProfile(userId);
    res.status(200).json({ runner });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch profile' });
  }
});
