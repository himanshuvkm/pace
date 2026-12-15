import { usersCollection, type StravaStats, type UserDoc } from '../db';
import { sanitizeUser, type UserProfile } from './auth.service';

export interface StravaActivity {
  id: number;
  name?: string;
  type?: string;
  sport_type?: string;
  distance: number; // meters
  moving_time: number; // seconds
  elapsed_time?: number;
  start_date?: string;
}

export interface SyncStravaInput {
  code?: string;
  access_token?: string;
  redirect_uri?: string;
  apply_verified_pace?: boolean;
  demo?: boolean;
}

const RUN_TYPES = new Set(['Run', 'TrailRun', 'VirtualRun']);

function createHttpError(message: string, status: number): Error & { status: number } {
  const error = new Error(message) as Error & { status: number };
  error.status = status;
  return error;
}

export function computeStravaTelemetry(activities: StravaActivity[]): StravaStats {
  const runs = activities
    .filter((act) => {
      const kind = act.sport_type || act.type || '';
      return RUN_TYPES.has(kind) && Number(act.distance) > 0 && Number(act.moving_time) > 0;
    })
    .slice(0, 10);

  if (runs.length === 0) {
    throw createHttpError('No recent running activities found in your Strava account', 400);
  }

  let totalDistanceMeters = 0;
  let totalMovingSeconds = 0;
  let maxDistanceMeters = 0;
  let best5kSec: number | null = null;
  let best10kSec: number | null = null;

  for (const run of runs) {
    const distance = Number(run.distance);
    const movingTime = Number(run.moving_time);
    totalDistanceMeters += distance;
    totalMovingSeconds += movingTime;
    if (distance > maxDistanceMeters) {
      maxDistanceMeters = distance;
    }

    if (distance >= 4800) {
      const est5k = Math.round(movingTime * (5000 / distance));
      if (best5kSec === null || est5k < best5kSec) {
        best5kSec = est5k;
      }
    }

    if (distance >= 9800) {
      const est10k = Math.round(movingTime * (10000 / distance));
      if (best10kSec === null || est10k < best10kSec) {
        best10kSec = est10k;
      }
    }
  }

  const totalDistanceKm = totalDistanceMeters / 1000;
  const verifiedAvgPace = Math.round(((totalMovingSeconds / 60) / totalDistanceKm) * 100) / 100;

  return {
    verified_avg_pace_min_per_km: verifiedAvgPace,
    longest_run_km: Math.round((maxDistanceMeters / 1000) * 10) / 10,
    best_5k_sec: best5kSec,
    best_10k_sec: best10kSec,
    activities_synced: runs.length,
    total_distance_km: Math.round(totalDistanceKm * 10) / 10,
    last_synced_at: new Date(),
  };
}

function buildDemoActivities(user: Pick<UserDoc, 'pace_min_per_km' | 'preferred_distance_km'>): StravaActivity[] {
  const basePaceSecPerKm = Math.max(210, Math.min(480, Math.round((user.pace_min_per_km || 5.2) * 60)));
  const baseDistKm = Math.max(3, Math.min(21.1, Number(user.preferred_distance_km || 5)));
  const distancesKm = [
    5.0,
    baseDistKm,
    10.2,
    Math.max(5.2, baseDistKm * 1.25),
    6.4,
    Math.max(8.0, baseDistKm),
    5.1,
    12.5,
    4.5,
    baseDistKm,
  ];

  return distancesKm.map((km, idx) => {
    const variance = (idx % 3 === 0 ? -8 : idx % 3 === 1 ? 4 : 0);
    const distMeters = Math.round(km * 1000);
    const movingSec = Math.round(km * (basePaceSecPerKm + variance));
    return {
      id: 900000 + idx,
      name: `Morning Run #${idx + 1}`,
      type: 'Run',
      sport_type: idx === 4 ? 'TrailRun' : 'Run',
      distance: distMeters,
      moving_time: movingSec,
      elapsed_time: movingSec + 25,
      start_date: new Date(Date.now() - idx * 86400000 * 2).toISOString(),
    };
  });
}

async function exchangeStravaCode(code: string, redirectUri?: string): Promise<{
  accessToken: string;
  athleteId: string | null;
}> {
  const clientId = process.env.STRAVA_CLIENT_ID?.trim();
  const clientSecret = process.env.STRAVA_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw createHttpError('Strava OAuth is not configured on the server', 503);
  }

  const tokenResp = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: 'authorization_code',
      ...(redirectUri ? { redirect_uri: redirectUri } : {}),
    }),
  });

  if (!tokenResp.ok) {
    const detail = await tokenResp.text().catch(() => '');
    throw createHttpError(
      `Failed to exchange Strava authorization code${detail ? `: ${detail.slice(0, 120)}` : ''}`,
      401
    );
  }

  const tokenData = (await tokenResp.json()) as {
    access_token?: string;
    athlete?: { id?: number | string };
  };
  if (!tokenData.access_token) {
    throw createHttpError('Strava did not return an access token', 401);
  }

  return {
    accessToken: tokenData.access_token,
    athleteId: tokenData.athlete?.id !== undefined ? String(tokenData.athlete.id) : null,
  };
}

async function fetchStravaActivities(accessToken: string): Promise<{
  activities: StravaActivity[];
  athleteId: string | null;
}> {
  const activitiesResp = await fetch('https://www.strava.com/api/v3/athlete/activities?per_page=10', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!activitiesResp.ok) {
    throw createHttpError('Failed to fetch activities from Strava API', 401);
  }

  const activities = (await activitiesResp.json()) as StravaActivity[];
  let athleteId: string | null = null;

  try {
    const athleteResp = await fetch('https://www.strava.com/api/v3/athlete', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (athleteResp.ok) {
      const athlete = (await athleteResp.json()) as { id?: number | string };
      if (athlete?.id !== undefined) {
        athleteId = String(athlete.id);
      }
    }
  } catch {
    // Non-fatal if athlete profile fetch fails
  }

  return { activities: Array.isArray(activities) ? activities : [], athleteId };
}

export async function syncStravaActivities(
  userId: string,
  input: SyncStravaInput
): Promise<{ user: UserProfile; strava_stats: StravaStats }> {
  const existingUser = await usersCollection().findOne(
    { id: userId },
    { projection: { _id: 0 } }
  );
  if (!existingUser) {
    throw createHttpError('User not found', 404);
  }

  let activities: StravaActivity[] = [];
  let athleteId: string | null = existingUser.strava_athlete_id ?? null;

  if (input.code) {
    const exchanged = await exchangeStravaCode(input.code, input.redirect_uri);
    athleteId = exchanged.athleteId ?? athleteId;
    const fetched = await fetchStravaActivities(exchanged.accessToken);
    activities = fetched.activities;
    athleteId = athleteId ?? fetched.athleteId;
  } else if (input.access_token) {
    const fetched = await fetchStravaActivities(input.access_token);
    activities = fetched.activities;
    athleteId = fetched.athleteId ?? athleteId;
  } else if (input.demo) {
    if (process.env.NODE_ENV === 'production') {
      throw createHttpError('Demo Strava sync is disabled in production', 403);
    }
    activities = buildDemoActivities(existingUser);
    athleteId = athleteId ?? `demo_${userId.slice(0, 8)}`;
  } else {
    throw createHttpError('Provide a Strava authorization code or access token', 400);
  }

  const stats = computeStravaTelemetry(activities);
  const updates: Partial<UserDoc> = {
    strava_verified: true,
    strava_athlete_id: athleteId,
    strava_stats: stats,
    updated_at: new Date(),
  };

  if (input.apply_verified_pace !== false) {
    updates.pace_min_per_km = stats.verified_avg_pace_min_per_km;
  }

  const updated = await usersCollection().findOneAndUpdate(
    { id: userId },
    { $set: updates },
    { returnDocument: 'after', projection: { _id: 0 } }
  );

  if (!updated) {
    throw createHttpError('User not found', 404);
  }

  return {
    user: sanitizeUser(updated),
    strava_stats: stats,
  };
}

export async function disconnectStrava(userId: string): Promise<UserProfile> {
  const updated = await usersCollection().findOneAndUpdate(
    { id: userId },
    {
      $set: {
        strava_verified: false,
        strava_athlete_id: null,
        strava_stats: null,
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
