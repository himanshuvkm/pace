import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';

import { query } from '../db';

const googleClient = new OAuth2Client();

export class AuthError extends Error {
  constructor(message: string, public readonly statusCode: number) {
    super(message);
    this.name = 'AuthError';
  }
}

interface DbUser {
  id: string;
  email: string;
  password_hash: string | null;
  name: string;
  avatar_url: string | null;
  auth_provider: 'local' | 'google';
  google_id: string | null;
  onboarding_completed: boolean;
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number | string;
  preferred_distance_km: number | string;
  preferred_time_slot: 'morning' | 'evening' | 'flexible';
  running_vibe: string[];
  streak_count: number;
  last_lat: number | string;
  last_lng: number | string;
  emergency_contact: string;
}

export type UserProfile = Omit<DbUser, 'password_hash' | 'google_id' | 'pace_min_per_km' | 'preferred_distance_km' | 'last_lat' | 'last_lng'> & {
  pace_min_per_km: number;
  preferred_distance_km: number;
  last_lat: number;
  last_lng: number;
};

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET must be configured before starting the server');
  return secret;
}

export function assertAuthConfig(): void {
  const secret = getJwtSecret();
  if (secret.length < 32 || secret.startsWith('replace-with-')) {
    throw new Error('JWT_SECRET must be at least 32 characters and must not use the example value');
  }
}

export function sanitizeUser(raw: DbUser): UserProfile {
  const { password_hash: _passwordHash, google_id: _googleId, ...user } = raw;
  return {
    ...user,
    pace_min_per_km: Number(user.pace_min_per_km),
    preferred_distance_km: Number(user.preferred_distance_km),
    last_lat: Number(user.last_lat),
    last_lng: Number(user.last_lng),
  };
}

export function generateToken(userId: string): string {
  return jwt.sign({ userId }, getJwtSecret(), { expiresIn: '30d' });
}

export function verifyToken(token: string): { userId: string } {
  const decoded = jwt.verify(token, getJwtSecret());
  if (typeof decoded === 'string' || typeof decoded.userId !== 'string') {
    throw new AuthError('Invalid or expired token', 401);
  }
  return { userId: decoded.userId };
}

export async function registerUser(name: string, email: string, password: string) {
  const cleanEmail = email.trim().toLowerCase();
  const existing = await query<{ id: string }>('SELECT id FROM users WHERE email = $1', [cleanEmail]);
  if (existing.rows.length > 0) throw new AuthError('An account with this email already exists', 409);

  const passwordHash = await bcrypt.hash(password, 10);
  const id = `usr_${randomUUID()}`;
  try {
    const result = await query<DbUser>(
      `INSERT INTO users (id, name, email, password_hash, auth_provider)
       VALUES ($1, $2, $3, $4, 'local') RETURNING *`,
      [id, name.trim(), cleanEmail, passwordHash]
    );
    const user = sanitizeUser(result.rows[0]);
    return { user, token: generateToken(user.id) };
  } catch (error) {
    if (isUniqueViolation(error)) throw new AuthError('An account with this email already exists', 409);
    throw error;
  }
}

export async function loginUser(email: string, password: string) {
  const cleanEmail = email.trim().toLowerCase();
  const result = await query<DbUser>('SELECT * FROM users WHERE email = $1', [cleanEmail]);
  const userRecord = result.rows[0];
  if (!userRecord) throw new AuthError('Invalid email or password', 401);
  if (!userRecord.password_hash) {
    throw new AuthError('This account uses Google sign in. Continue with Google.', 400);
  }

  if (!await bcrypt.compare(password, userRecord.password_hash)) {
    throw new AuthError('Invalid email or password', 401);
  }
  const user = sanitizeUser(userRecord);
  return { user, token: generateToken(user.id) };
}

export async function getUserById(userId: string): Promise<UserProfile> {
  const result = await query<DbUser>('SELECT * FROM users WHERE id = $1', [userId]);
  const user = result.rows[0];
  if (!user) throw new AuthError('User not found', 404);
  return sanitizeUser(user);
}

export async function loginWithGoogleIdToken(idToken: string) {
  const audienceConfig = process.env.GOOGLE_CLIENT_IDS || process.env.GOOGLE_CLIENT_ID;
  const audiences = audienceConfig?.split(',').map((value) => value.trim()).filter(Boolean);
  if (!audiences?.length) throw new AuthError('Google sign in is not configured on the server', 503);

  let payload: JwtPayload | undefined;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: audiences });
    payload = ticket.getPayload();
  } catch {
    throw new AuthError('Invalid Google ID token', 401);
  }

  if (!payload?.email || payload.email_verified !== true || !payload.sub) {
    throw new AuthError('Google token must contain a verified email address', 400);
  }

  const googleId = payload.sub;
  const email = payload.email.trim().toLowerCase();
  const name = payload.name?.trim() || payload.given_name?.trim() || 'Runner';
  const avatarUrl = payload.picture ?? null;
  const result = await query<DbUser>('SELECT * FROM users WHERE google_id = $1 OR email = $2', [googleId, email]);
  let userRecord = result.rows[0];

  if (!userRecord) {
    const id = `usr_${randomUUID()}`;
    try {
      const inserted = await query<DbUser>(
        `INSERT INTO users (id, name, email, avatar_url, auth_provider, google_id)
         VALUES ($1, $2, $3, $4, 'google', $5) RETURNING *`,
        [id, name, email, avatarUrl, googleId]
      );
      userRecord = inserted.rows[0];
    } catch (error) {
      if (isUniqueViolation(error)) throw new AuthError('This Google account is already linked to another user', 409);
      throw error;
    }
  } else if (userRecord.google_id && userRecord.google_id !== googleId) {
    throw new AuthError('This email is already linked to a different Google account', 409);
  } else if (!userRecord.google_id) {
    const updated = await query<DbUser>(
      `UPDATE users SET google_id = $1, avatar_url = COALESCE(avatar_url, $2), updated_at = CURRENT_TIMESTAMP
       WHERE id = $3 RETURNING *`,
      [googleId, avatarUrl, userRecord.id]
    );
    userRecord = updated.rows[0];
  }

  const user = sanitizeUser(userRecord);
  return { user, token: generateToken(user.id) };
}

export interface OnboardingInput {
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: 'morning' | 'evening' | 'flexible';
  running_vibe: string[];
}

export async function updateOnboarding(userId: string, params: OnboardingInput): Promise<UserProfile> {
  const result = await query<DbUser>(
    `UPDATE users
     SET mode_preference = $1, pace_min_per_km = $2, preferred_distance_km = $3,
         preferred_time_slot = $4, running_vibe = $5, onboarding_completed = true,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $6 RETURNING *`,
    [params.mode_preference, params.pace_min_per_km, params.preferred_distance_km, params.preferred_time_slot, params.running_vibe, userId]
  );
  const user = result.rows[0];
  if (!user) throw new AuthError('User not found', 404);
  return sanitizeUser(user);
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}
