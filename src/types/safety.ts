export type SafetyTimerStatus =
  | 'active'
  | 'alerted'
  | 'acknowledged'
  | 'dispatched'
  | 'completed'
  | 'cancelled';

export interface SafetyTimer {
  id: string;
  user_id: string;
  invite_id: string | null;
  partner_name: string;
  meeting_spot: string;
  duration_minutes: number;
  grace_minutes: number;
  emergency_contact: string;
  last_lat: number;
  last_lng: number;
  status: SafetyTimerStatus;
  expires_at: string;
  grace_expires_at: string;
  alerted_at: string | null;
  acknowledged_at: string | null;
  dispatched_at: string | null;
  dispatch_failed?: boolean;
  dispatch_payload: string | null;
  created_at: string;
  updated_at: string;
}
