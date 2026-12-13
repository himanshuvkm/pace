export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  auth_provider: 'local' | 'google';
  onboarding_completed: boolean;
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: 'morning' | 'evening' | 'flexible';
  running_vibe: string[];
  streak_count: number;
  reputation_score?: number;
  total_runs_completed?: number;
  endorsement_counts?: Record<string, number>;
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
  running_vibe: string[];
}
