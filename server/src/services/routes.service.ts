import crypto from 'crypto';
import { query } from '../db';

export interface RunningRoute {
  id: string;
  creator_id: string | null;
  title: string;
  description: string;
  distance_km: number;
  surface_type: string;
  elevation_gain_m: number;
  location_name: string;
  waypoints: any[];
  is_public: boolean;
  created_at: string;
}

export interface CreateRouteInput {
  title: string;
  description?: string;
  distance_km: number;
  surface_type?: string;
  elevation_gain_m?: number;
  location_name: string;
  waypoints?: any[];
  is_public?: boolean;
}

export async function getRoutes(): Promise<RunningRoute[]> {
  const res = await query<any>(
    `SELECT * FROM routes
     WHERE is_public = true
     ORDER BY created_at DESC`
  );

  return res.rows.map((row) => ({
    id: row.id,
    creator_id: row.creator_id,
    title: row.title,
    description: row.description || '',
    distance_km: Number(row.distance_km),
    surface_type: row.surface_type || 'road',
    elevation_gain_m: Number(row.elevation_gain_m || 0),
    location_name: row.location_name,
    waypoints: typeof row.waypoints === 'string' ? JSON.parse(row.waypoints) : (row.waypoints || []),
    is_public: row.is_public,
    created_at: row.created_at,
  }));
}

export async function createRoute(
  creatorId: string,
  input: CreateRouteInput
): Promise<RunningRoute> {
  const id = crypto.randomUUID();
  const res = await query<any>(
    `INSERT INTO routes (
      id, creator_id, title, description, distance_km,
      surface_type, elevation_gain_m, location_name, waypoints, is_public
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *`,
    [
      id,
      creatorId,
      input.title,
      input.description || '',
      input.distance_km,
      input.surface_type || 'road',
      input.elevation_gain_m || 20,
      input.location_name,
      JSON.stringify(input.waypoints || []),
      input.is_public ?? true,
    ]
  );

  const row = res.rows[0];
  return {
    ...row,
    distance_km: Number(row.distance_km),
    elevation_gain_m: Number(row.elevation_gain_m),
    waypoints: typeof row.waypoints === 'string' ? JSON.parse(row.waypoints) : row.waypoints,
  };
}
