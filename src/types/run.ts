export type PaceAccuracy = 'faster' | 'spot_on' | 'slower';

export const ENDORSEMENT_BADGES = [
  '#Punctual',
  '#GreatPacer',
  '#GreatConversations',
  '#NegativeSplitter',
] as const;

export interface RunReview {
  id: string;
  invite_id: string;
  reviewer_id: string;
  reviewee_id: string;
  pace_accuracy: PaceAccuracy;
  endorsements: string[];
  notes: string;
  created_at: string;
}

export interface CafeVoucher {
  id: string;
  code: string;
  user_id: string;
  invite_id: string;
  cafe_id: string;
  cafe_name: string;
  cafe_address: string;
  cafe_logo_url: string;
  discount_pct: number;
  perk_label: string;
  distance_to_spot_km: number;
  redeemed: boolean;
  redeemed_at: string | null;
  expires_at: string;
  created_at: string;
}

export interface CafePartner {
  id: string;
  name: string;
  brand: string;
  address: string;
  lat: number;
  lng: number;
  logo_url: string;
  discount_pct: number;
  perk_label: string;
  distance_km?: number;
}

export interface RunSummaryResponse {
  invite: {
    id: string;
    sender_id: string;
    receiver_id: string;
    run_mode: 'pace_partner' | 'running_date';
    target_date: string;
    target_time: string;
    meeting_spot_name: string;
    meeting_lat: number;
    meeting_lng: number;
    planned_distance_km: number;
    post_run_plan: string | null;
    route_id: string | null;
    status: 'pending' | 'accepted' | 'arrived_at_spot' | 'declined' | 'completed';
  };
  me: {
    id: string;
    name: string;
    avatar_url: string | null;
    pace_min_per_km: number;
    streak_count: number;
    reputation_score: number;
    total_runs_completed: number;
  } | null;
  partner: {
    id: string;
    name: string;
    avatar_url: string | null;
    pace_min_per_km: number;
    streak_count: number;
    reputation_score: number;
    total_runs_completed: number;
    endorsement_counts: Record<string, number>;
  } | null;
  my_review: RunReview | null;
  partner_review: RunReview | null;
  voucher: CafeVoucher | null;
  nearby_cafe: CafePartner | null;
}
