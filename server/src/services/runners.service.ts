import {excludedPartners} from './blocks.service';
import { usersCollection } from '../db';

export interface NearbyRunnersOptions {
  mode?: 'pace_partner' | 'running_date' | 'both';
  radiusKm?: number;
  lat?: number;
  lng?: number;
}

export interface RunnerWithMatch {
  id: string;
  name: string;
  email?: string;
  avatar_url: string | null;
  avatar_thumbnail_url?: string | null;
  bio: string;
  age?: number;
  endorsement_counts?: Record<string, number>;
  gender: string;
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: string;
  running_vibe: string[];
  streak_count: number;
  reputation_score?: number;
  total_runs_completed?: number;
  strava_verified?: boolean;
  strava_stats?: {
    verified_avg_pace_min_per_km: number;
    longest_run_km: number;
    best_5k_sec: number | null;
    best_10k_sec: number | null;
    activities_synced: number;
    total_distance_km: number;
  } | null;
  last_lat: number;
  last_lng: number;
  distance_km: number;
  match_score: number;
}

export function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function calculatePaceScore(userPace: number, runnerPace: number): number {
  const delta = Math.abs(userPace - runnerPace);
  // Clamped between 50% and 100%
  return Math.max(50, Math.min(100, Math.round(100 - delta * 20)));
}

export async function getNearbyRunners(
  userId: string,
  options: NearbyRunnersOptions = {}
): Promise<RunnerWithMatch[]> {
  const currentUser = await usersCollection().findOne(
    { id: userId },
    {
      projection: {
        _id: 0,
        id: 1,
        pace_min_per_km: 1,
        last_lat: 1,
        last_lng: 1,
        mode_preference: 1,
      },
    }
  );

  const userPace = currentUser ? Number(currentUser.pace_min_per_km) : 5.3;
  const userLat = options.lat ?? (currentUser ? currentUser.last_lat : 28.6139);
  const userLng = options.lng ?? (currentUser ? currentUser.last_lng : 77.2090);
  const radius = options.radiusKm ?? 10;
  const mode = options.mode ?? 'both';

  const excluded=await excludedPartners(userId);
  const runners = await usersCollection()
    .find(
      { id: { $ne: userId }, onboarding_completed: true },
      {
        projection: {
          _id: 0,
          id: 1,
          name: 1,
          avatar_url: 1,
          avatar_thumbnail_url: 1,
          bio: 1,
          gender: 1,
          age: 1,
          endorsement_counts: 1,
          mode_preference: 1,
          pace_min_per_km: 1,
          preferred_distance_km: 1,
          preferred_time_slot: 1,
          running_vibe: 1,
          streak_count: 1,
          reputation_score: 1,
          total_runs_completed: 1,
          strava_verified: 1,
          strava_stats: 1,
          last_lat: 1,
          last_lng: 1,
        },
      }
    )
    .toArray();

  const matchedRunners: RunnerWithMatch[] = [];

  for (const row of runners) {
    const runnerMode = row.mode_preference;

    // Filter by mode
    if(excluded.has(row.id)) continue;
    if (mode === 'pace_partner' && runnerMode !== 'pace_partner' && runnerMode !== 'both') {
      continue;
    }
    if (mode === 'running_date' && runnerMode !== 'running_date' && runnerMode !== 'both') {
      continue;
    }

    const runnerPace = Number(row.pace_min_per_km);
    // Filter and measure against the public grid too, to avoid revealing finer distances.
    const lat = Math.round(row.last_lat * 100) / 100;
    const lng = Math.round(row.last_lng * 100) / 100;
    const distance = haversineDistanceKm(userLat, userLng, lat, lng);

    if (distance <= radius) {
      const matchScore = calculatePaceScore(userPace, runnerPace);
      matchedRunners.push({
        id: row.id,
        name: row.name,
        avatar_url: row.avatar_url,
        avatar_thumbnail_url: row.avatar_thumbnail_url ?? null,
        bio: row.bio || '',
        age: row.age,
        endorsement_counts: row.endorsement_counts,
        gender: row.gender || '',
        mode_preference: row.mode_preference,
        pace_min_per_km: runnerPace,
        preferred_distance_km: Number(row.preferred_distance_km),
        preferred_time_slot: row.preferred_time_slot,
        running_vibe: Array.isArray(row.running_vibe) ? row.running_vibe : [],
        streak_count: row.streak_count || 1,
        reputation_score: Number(row.reputation_score ?? 100),
        total_runs_completed: Number(row.total_runs_completed ?? 0),
        strava_verified: Boolean(row.strava_verified),
        strava_stats: row.strava_stats ?? null,
        last_lat: lat,
        last_lng: lng,
        distance_km: distance,
        match_score: matchScore,
      });
    }
  }

  // Sort by compatibility score descending, then distance ascending
  matchedRunners.sort((a, b) => {
    if (b.match_score !== a.match_score) {
      return b.match_score - a.match_score;
    }
    return a.distance_km - b.distance_km;
  });

  return matchedRunners;
}
