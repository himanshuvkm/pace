import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';

import { usersCollection, isDuplicateKeyError, type UserDoc } from '../db';

const googleClient = new OAuth2Client();

export class AuthError extends Error {
  constructor(message: string, public readonly statusCode: number) {
    super(message);
    this.name = 'AuthError';
  }
}

export type UserProfile = Omit<UserDoc, 'password_hash' | 'google_id'>;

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

export function sanitizeUser(raw: UserDoc & { _id?: unknown }): UserProfile {
  const { password_hash: _passwordHash, google_id: _googleId, _id: _mongoId, ...user } = raw;
  return {
    ...user,
    avatar_thumbnail_url: user.avatar_thumbnail_url ?? null,
    pace_min_per_km: Number(user.pace_min_per_km),
    preferred_distance_km: Number(user.preferred_distance_km),
    last_lat: Number(user.last_lat),
    last_lng: Number(user.last_lng),
    reputation_score: Number(user.reputation_score ?? 100),
    total_runs_completed: Number(user.total_runs_completed ?? 0),
    endorsement_counts: user.endorsement_counts ?? {},
    strava_verified: Boolean(user.strava_verified),
    strava_athlete_id: user.strava_athlete_id ?? null,
    strava_stats: user.strava_stats ?? null,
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

function buildNewUserDoc(overrides: Partial<UserDoc> & Pick<UserDoc, 'id' | 'name' | 'email' | 'auth_provider'>): UserDoc {
  const now = new Date();
  return {
    password_hash: null,
    avatar_url: null,
    avatar_thumbnail_url: null,
    google_id: null,
    onboarding_completed: false,
    bio: '',
    gender: '',
    mode_preference: 'both',
    pace_min_per_km: 5.30,
    preferred_distance_km: 5.0,
    preferred_time_slot: 'morning',
    running_vibe: [],
    streak_count: 1,
    reputation_score: 100,
    total_runs_completed: 0,
    endorsement_counts: {},
    strava_verified: false,
    strava_athlete_id: null,
    strava_stats: null,
    last_lat: 28.6139,
    last_lng: 77.2090,
    emergency_contact: '',
    push_token: null,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

export async function registerUser(name: string, email: string, password: string) {
  const cleanEmail = email.trim().toLowerCase();
  const existing = await usersCollection().findOne({ email: cleanEmail }, { projection: { _id: 0, id: 1 } });
  if (existing) throw new AuthError('An account with this email already exists', 409);

  const passwordHash = await bcrypt.hash(password, 10);
  const id = `usr_${randomUUID()}`;
  const doc = buildNewUserDoc({
    id,
    name: name.trim(),
    email: cleanEmail,
    password_hash: passwordHash,
    auth_provider: 'local',
  });

  try {
    await usersCollection().insertOne(doc);
    const user = sanitizeUser(doc);
    return { user, token: generateToken(user.id) };
  } catch (error) {
    if (isDuplicateKeyError(error)) throw new AuthError('An account with this email already exists', 409);
    throw error;
  }
}

export async function loginUser(email: string, password: string) {
  const cleanEmail = email.trim().toLowerCase();
  const userRecord = await usersCollection().findOne({ email: cleanEmail }, { projection: { _id: 0 } });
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
  const user = await usersCollection().findOne({ id: userId }, { projection: { _id: 0 } });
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

  let userRecord: UserDoc | null = await usersCollection().findOne<UserDoc>(
    { $or: [{ google_id: googleId }, { email }] },
    { projection: { _id: 0 } }
  );

  if (!userRecord) {
    const id = `usr_${randomUUID()}`;
    const newDoc = buildNewUserDoc({
      id,
      name,
      email,
      avatar_url: avatarUrl,
      auth_provider: 'google',
      google_id: googleId,
    });
    try {
      await usersCollection().insertOne(newDoc);
      userRecord = newDoc;
    } catch (error) {
      if (isDuplicateKeyError(error)) throw new AuthError('This Google account is already linked to another user', 409);
      throw error;
    }
  } else if (userRecord.google_id && userRecord.google_id !== googleId) {
    throw new AuthError('This email is already linked to a different Google account', 409);
  } else if (!userRecord.google_id) {
    const setFields: Partial<UserDoc> = {
      google_id: googleId,
      updated_at: new Date(),
    };
    if (!userRecord.avatar_url && avatarUrl) {
      setFields.avatar_url = avatarUrl;
    }
    const updated = await usersCollection().findOneAndUpdate(
      { id: userRecord.id },
      { $set: setFields },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
    if (!updated) throw new AuthError('User not found', 404);
    userRecord = updated;
  }

  const user = sanitizeUser(userRecord);
  return { user, token: generateToken(user.id) };
}

export interface OnboardingInput {
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: 'morning' | 'evening' | 'flexible';
  age?: number;
  gender?: string;
  running_vibe: string[];
}

export async function updateOnboarding(userId: string, params: OnboardingInput): Promise<UserProfile> {
  const updated = await usersCollection().findOneAndUpdate(
    { id: userId },
    {
      $set: {
        mode_preference: params.mode_preference,
        pace_min_per_km: params.pace_min_per_km,
        preferred_distance_km: params.preferred_distance_km,
        preferred_time_slot: params.preferred_time_slot,
        ...(params.age && {age: params.age}),
        ...(params.gender && {gender: params.gender}),
        running_vibe: params.running_vibe,
        onboarding_completed: true,
        updated_at: new Date(),
      },
    },
    { returnDocument: 'after', projection: { _id: 0 } }
  );
  if (!updated) throw new AuthError('User not found', 404);
  return sanitizeUser(updated);
}
