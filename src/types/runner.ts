import type { StravaStats } from './auth';

export interface Runner {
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
  strava_stats?: StravaStats | null;
  last_lat: number;
  last_lng: number;
  distance_km: number;
  match_score: number;
}
