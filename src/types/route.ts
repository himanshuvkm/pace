export interface RunningRoute {
  id: string;
  creator_id: string | null;
  title: string;
  description: string;
  distance_km: number;
  surface_type: string;
  elevation_gain_m: number;
  location_name: string;
  waypoints: { lat: number; lng: number; label?: string }[];
  is_public: boolean;
  created_at: string;
}
