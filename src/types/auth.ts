export interface StravaStats {
  verified_avg_pace_min_per_km: number;
  longest_run_km: number;
  best_5k_sec: number | null;
  best_10k_sec: number | null;
  activities_synced: number;
  total_distance_km: number;
  last_synced_at?: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  avatar_thumbnail_url?: string | null;
  auth_provider: 'local' | 'google';
  onboarding_completed: boolean;
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: 'morning' | 'evening' | 'flexible';
  age?: number;
  gender?: string;
  running_vibe: string[];
  streak_count: number;
  reputation_score?: number;
  total_runs_completed?: number;
  endorsement_counts?: Record<string, number>;
  strava_verified?: boolean;
  strava_athlete_id?: string | null;
  strava_stats?: StravaStats | null;
  last_lat: number;
  last_lng: number;
  emergency_contact: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface OnboardingParams {
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: 'morning' | 'evening' | 'flexible';
  age?: number;
  gender?: string;
  running_vibe: string[];
}
