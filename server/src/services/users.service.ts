import { query } from '../db';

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
  const updates: string[] = ['updated_at = CURRENT_TIMESTAMP'];
  const values: any[] = [];
  let paramIdx = 1;

  if (input.bio !== undefined) {
    updates.push(`bio = $${paramIdx++}`);
    values.push(input.bio);
  }
  if (input.gender !== undefined) {
    updates.push(`gender = $${paramIdx++}`);
    values.push(input.gender);
  }
  if (input.mode_preference !== undefined) {
    updates.push(`mode_preference = $${paramIdx++}`);
    values.push(input.mode_preference);
  }
  if (input.pace_min_per_km !== undefined) {
    updates.push(`pace_min_per_km = $${paramIdx++}`);
    values.push(input.pace_min_per_km);
  }
  if (input.preferred_distance_km !== undefined) {
    updates.push(`preferred_distance_km = $${paramIdx++}`);
    values.push(input.preferred_distance_km);
  }
  if (input.preferred_time_slot !== undefined) {
    updates.push(`preferred_time_slot = $${paramIdx++}`);
    values.push(input.preferred_time_slot);
  }
  if (input.running_vibe !== undefined) {
    updates.push(`running_vibe = $${paramIdx++}`);
    values.push(input.running_vibe);
  }
  if (input.last_lat !== undefined) {
    updates.push(`last_lat = $${paramIdx++}`);
    values.push(input.last_lat);
  }
  if (input.last_lng !== undefined) {
    updates.push(`last_lng = $${paramIdx++}`);
    values.push(input.last_lng);
  }
  if (input.emergency_contact !== undefined) {
    updates.push(`emergency_contact = $${paramIdx++}`);
    values.push(input.emergency_contact);
  }

  values.push(userId);
  const res = await query<any>(
    `UPDATE users
     SET ${updates.join(', ')}
     WHERE id = $${paramIdx}
     RETURNING id, email, name, avatar_url, bio, gender, mode_preference,
               pace_min_per_km, preferred_distance_km, preferred_time_slot,
               running_vibe, streak_count, last_lat, last_lng, emergency_contact,
               onboarding_completed, auth_provider`,
    values
  );

  if (res.rows.length === 0) {
    const error = new Error('User not found');
    (error as any).status = 404;
    throw error;
  }

  const row = res.rows[0];
  return {
    ...row,
    pace_min_per_km: Number(row.pace_min_per_km),
    preferred_distance_km: Number(row.preferred_distance_km),
    running_vibe: Array.isArray(row.running_vibe) ? row.running_vibe : [],
  };
}

export async function updateUserPushToken(userId: string, pushToken: string) {
  const res = await query<any>(
    `UPDATE users
     SET push_token = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
     RETURNING id, name, email, push_token`,
    [pushToken, userId]
  );
  if (res.rows.length === 0) {
    const error = new Error('User not found');
    (error as any).status = 404;
    throw error;
  }
  return res.rows[0];
}

export async function getPublicRunnerProfile(id: string) {
  const res = await query<any>(
    `SELECT id, name, avatar_url, bio, gender, mode_preference,
            pace_min_per_km, preferred_distance_km, preferred_time_slot,
            running_vibe, streak_count, last_lat, last_lng
     FROM users
     WHERE id = $1`,
    [id]
  );

  if (res.rows.length === 0) {
    const error = new Error('Runner not found');
    (error as any).status = 404;
    throw error;
  }

  const row = res.rows[0];
  return {
    ...row,
    pace_min_per_km: Number(row.pace_min_per_km),
    preferred_distance_km: Number(row.preferred_distance_km),
    running_vibe: Array.isArray(row.running_vibe) ? row.running_vibe : [],
  };
}
