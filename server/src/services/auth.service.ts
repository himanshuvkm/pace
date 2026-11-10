import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { query } from '../db';

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'runmate-development-secret-key-32chars';
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  auth_provider: string;
  onboarding_completed: boolean;
  mode_preference: string;
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: string;
  running_vibe: string[];
  streak_count: number;
  last_lat: number;
  last_lng: number;
  emergency_contact: string;
}

export function sanitizeUser(raw: any): UserProfile {
  const { password_hash, ...sanitized } = raw;
  return {
    ...sanitized,
    pace_min_per_km: Number(sanitized.pace_min_per_km),
    preferred_distance_km: Number(sanitized.preferred_distance_km),
    last_lat: Number(sanitized.last_lat),
    last_lng: Number(sanitized.last_lng)
  };
}

export function generateToken(userId: string): string {
  return jwt.sign({ userId }, getJwtSecret(), { expiresIn: '30d' });
}

export function verifyToken(token: string): { userId: string } {
  return jwt.verify(token, getJwtSecret()) as { userId: string };
}

export async function registerUser(name: string, email: string, password: string) {
  const cleanEmail = email.trim().toLowerCase();
  const existing = await query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
  if (existing.rows.length > 0) {
    const error: any = new Error('An account with this email already exists');
    error.statusCode = 409;
    throw error;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

  const insertResult = await query(
    `INSERT INTO users (id, name, email, password_hash, auth_provider)
     VALUES ($1, $2, $3, $4, 'local')
     RETURNING *`,
    [id, name.trim(), cleanEmail, passwordHash]
  );

  const user = sanitizeUser(insertResult.rows[0]);
  const token = generateToken(user.id);
  return { user, token };
}

export async function loginUser(email: string, password: string) {
  const cleanEmail = email.trim().toLowerCase();
  const result = await query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
  if (result.rows.length === 0) {
    const error: any = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  const userRecord = result.rows[0];
  if (!userRecord.password_hash) {
    const error: any = new Error('This account was created with Google Sign-In. Please sign in with Google.');
    error.statusCode = 400;
    throw error;
  }

  const match = await bcrypt.compare(password, userRecord.password_hash);
  if (!match) {
    const error: any = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  const user = sanitizeUser(userRecord);
  const token = generateToken(user.id);
  return { user, token };
}

export async function getUserById(userId: string) {
  const result = await query('SELECT * FROM users WHERE id = $1', [userId]);
  if (result.rows.length === 0) {
    const error: any = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return sanitizeUser(result.rows[0]);
}

export async function loginWithGoogleIdToken(idToken: string) {
  let payload: any;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID
    });
    payload = ticket.getPayload();
  } catch (err: any) {
    const error: any = new Error('Invalid Google ID token');
    error.statusCode = 401;
    throw error;
  }

  if (!payload || !payload.email) {
    const error: any = new Error('Google token did not contain email');
    error.statusCode = 400;
    throw error;
  }

  const googleId = payload.sub;
  const email = payload.email.toLowerCase();
  const name = payload.name || payload.given_name || 'Runner';
  const avatarUrl = payload.picture || null;

  // Check if user exists by google_id or email
  let result = await query(
    'SELECT * FROM users WHERE google_id = $1 OR email = $2',
    [googleId, email]
  );

  let userRecord;
  if (result.rows.length === 0) {
    const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const insertRes = await query(
      `INSERT INTO users (id, name, email, avatar_url, auth_provider, google_id)
       VALUES ($1, $2, $3, $4, 'google', $5)
       RETURNING *`,
      [id, name, email, avatarUrl, googleId]
    );
    userRecord = insertRes.rows[0];
  } else {
    userRecord = result.rows[0];
    if (!userRecord.google_id) {
      await query(
        'UPDATE users SET google_id = $1, avatar_url = COALESCE(avatar_url, $2) WHERE id = $3',
        [googleId, avatarUrl, userRecord.id]
      );
      userRecord.google_id = googleId;
      if (!userRecord.avatar_url) userRecord.avatar_url = avatarUrl;
    }
  }

  const user = sanitizeUser(userRecord);
  const token = generateToken(user.id);
  return { user, token };
}

export async function updateOnboarding(
  userId: string,
  params: {
    mode_preference?: string;
    pace_min_per_km?: number;
    preferred_distance_km?: number;
    preferred_time_slot?: string;
    running_vibe?: string[];
  }
) {
  const {
    mode_preference = 'both',
    pace_min_per_km = 5.30,
    preferred_distance_km = 5.0,
    preferred_time_slot = 'morning',
    running_vibe = []
  } = params;

  const result = await query(
    `UPDATE users
     SET mode_preference = $1,
         pace_min_per_km = $2,
         preferred_distance_km = $3,
         preferred_time_slot = $4,
         running_vibe = $5,
         onboarding_completed = true,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $6
     RETURNING *`,
    [mode_preference, pace_min_per_km, preferred_distance_km, preferred_time_slot, running_vibe, userId]
  );

  if (result.rows.length === 0) {
    const error: any = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  return sanitizeUser(result.rows[0]);
}
