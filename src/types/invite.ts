export interface RendezvousContract {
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
  message?: string;
  post_run_plan: string | null;
  route_id: string | null;
  status: 'pending' | 'accepted' | 'arrived_at_spot' | 'declined' | 'completed';
  sender_arrived?: boolean;
  receiver_arrived?: boolean;
  sender_arrived_at?: string | null;
  receiver_arrived_at?: string | null;
  created_at: string;
  updated_at?: string;
  sender?: {
    id: string;
    name: string;
    avatar_url: string | null;
    pace_min_per_km: number;
  };
  receiver?: {
    id: string;
    name: string;
    avatar_url: string | null;
    pace_min_per_km: number;
  };
  route?: {
    id: string;
    title: string;
    distance_km: number;
    location_name: string;
  } | null;
}

export interface CreateInviteInput {
  receiver_id: string;
  run_mode: 'pace_partner' | 'running_date';
  target_date: string;
  target_time: string;
  meeting_spot_name: string;
  meeting_lat: number;
  meeting_lng: number;
  planned_distance_km: number;
  post_run_plan?: string;
  route_id?: string;
}
