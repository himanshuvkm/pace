import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db';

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
