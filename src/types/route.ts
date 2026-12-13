export interface RouteWaypoint {
  lat: number;
  lng: number;
  label?: string;
  elevation_m?: number;
}

export interface SurfaceBreakdown {
  road_pct: number;
  trail_pct: number;
  track_pct?: number;
}

export interface RunningRoute {
  id: string;
  creator_id: string | null;
  title: string;
  description: string;
  distance_km: number;
  surface_type: string;
  surface_breakdown?: SurfaceBreakdown;
  elevation_gain_m: number;
  elevation_profile?: number[];
  location_name: string;
  waypoints: RouteWaypoint[];
  source?: 'curated' | 'custom' | 'gpx';
  is_public: boolean;
  created_at: string;
}
