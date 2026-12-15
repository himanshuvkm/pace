import { usersCollection, type UserDoc } from '../db';

export interface UpdateUserProfileInput {
  bio?: string;
  gender?: string;
  mode_preference?: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km?: number;
  preferred_distance_km?: number;
  preferred_time_slot?: 'morning' | 'evening' | 'flexible';
  running_vibe?: string[];
  last_lat?: number;
  last_lng?: number;
  emergency_contact?: string;
}

export async function updateUserProfile(
  userId: string,
  input: UpdateUserProfileInput
) {
  const updates: Partial<UserDoc> = {
    updated_at: new Date(),
  };

  if (input.bio !== undefined) updates.bio = input.bio;
  if (input.gender !== undefined) updates.gender = input.gender;
  if (input.mode_preference !== undefined) updates.mode_preference = input.mode_preference;
  if (input.pace_min_per_km !== undefined) updates.pace_min_per_km = input.pace_min_per_km;
  if (input.preferred_distance_km !== undefined) updates.preferred_distance_km = input.preferred_distance_km;
  if (input.preferred_time_slot !== undefined) updates.preferred_time_slot = input.preferred_time_slot;
  if (input.running_vibe !== undefined) updates.running_vibe = input.running_vibe;
  if (input.last_lat !== undefined) updates.last_lat = input.last_lat;
  if (input.last_lng !== undefined) updates.last_lng = input.last_lng;
  if (input.emergency_contact !== undefined) updates.emergency_contact = input.emergency_contact;

  const row = await usersCollection().findOneAndUpdate(
    { id: userId },
    { $set: updates },
    {
      returnDocument: 'after',
      projection: {
        _id: 0,
        id: 1,
        email: 1,
        name: 1,
        avatar_url: 1,
        avatar_thumbnail_url: 1,
        bio: 1,
        gender: 1,
        mode_preference: 1,
        pace_min_per_km: 1,
        preferred_distance_km: 1,
        preferred_time_slot: 1,
        running_vibe: 1,
        streak_count: 1,
        reputation_score: 1,
        total_runs_completed: 1,
        endorsement_counts: 1,
        strava_verified: 1,
        strava_stats: 1,
        last_lat: 1,
        last_lng: 1,
        emergency_contact: 1,
        onboarding_completed: 1,
        auth_provider: 1,
      },
    }
  );

  if (!row) {
    const error = new Error('User not found');
    (error as any).status = 404;
    throw error;
  }

  return {
    ...row,
    pace_min_per_km: Number(row.pace_min_per_km),
    preferred_distance_km: Number(row.preferred_distance_km),
    running_vibe: Array.isArray(row.running_vibe) ? row.running_vibe : [],
    reputation_score: Number(row.reputation_score ?? 100),
    total_runs_completed: Number(row.total_runs_completed ?? 0),
    endorsement_counts: row.endorsement_counts ?? {},
    avatar_thumbnail_url: row.avatar_thumbnail_url ?? null,
    strava_verified: Boolean(row.strava_verified),
    strava_stats: row.strava_stats ?? null,
  };
}

export async function updateUserPushToken(userId: string, pushToken: string) {
  const updated = await usersCollection().findOneAndUpdate(
    { id: userId },
    { $set: { push_token: pushToken, updated_at: new Date() } },
    {
      returnDocument: 'after',
      projection: {
        _id: 0,
        id: 1,
        name: 1,
        email: 1,
        push_token: 1,
      },
    }
  );

  if (!updated) {
    const error = new Error('User not found');
    (error as any).status = 404;
    throw error;
  }
  return updated;
}

export async function getPublicRunnerProfile(id: string) {
  const row = await usersCollection().findOne(
    { id },
    {
      projection: {
        _id: 0,
        id: 1,
        name: 1,
        avatar_url: 1,
        avatar_thumbnail_url: 1,
        bio: 1,
        gender: 1,
        mode_preference: 1,
        pace_min_per_km: 1,
        preferred_distance_km: 1,
        preferred_time_slot: 1,
        running_vibe: 1,
        streak_count: 1,
        reputation_score: 1,
        total_runs_completed: 1,
        endorsement_counts: 1,
        strava_verified: 1,
        strava_stats: 1,
        last_lat: 1,
        last_lng: 1,
      },
    }
  );

  if (!row) {
    const error = new Error('Runner not found');
    (error as any).status = 404;
    throw error;
  }

  return {
    ...row,
    avatar_thumbnail_url: row.avatar_thumbnail_url ?? null,
    pace_min_per_km: Number(row.pace_min_per_km),
    preferred_distance_km: Number(row.preferred_distance_km),
    running_vibe: Array.isArray(row.running_vibe) ? row.running_vibe : [],
    reputation_score: Number(row.reputation_score ?? 100),
    total_runs_completed: Number(row.total_runs_completed ?? 0),
    endorsement_counts: row.endorsement_counts ?? {},
    strava_verified: Boolean(row.strava_verified),
    strava_stats: row.strava_stats ?? null,
  };
}
