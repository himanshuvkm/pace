import crypto from 'crypto';
import { routesCollection, type RouteWaypoint } from '../db';

export interface RunningRoute {
  id: string;
  creator_id: string | null;
  title: string;
  description: string;
  distance_km: number;
  surface_type: string;
  elevation_gain_m: number;
  location_name: string;
  waypoints: RouteWaypoint[];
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
  waypoints?: RouteWaypoint[];
  is_public?: boolean;
}

export async function getRoutes(): Promise<RunningRoute[]> {
  const rows = await routesCollection()
    .find({ is_public: true }, { projection: { _id: 0 } })
    .sort({ created_at: -1 })
    .toArray();

  return rows.map((row) => ({
    id: row.id,
    creator_id: row.creator_id,
    title: row.title,
    description: row.description || '',
    distance_km: Number(row.distance_km),
    surface_type: row.surface_type || 'road',
    elevation_gain_m: Number(row.elevation_gain_m || 0),
    location_name: row.location_name,
    waypoints: Array.isArray(row.waypoints) ? row.waypoints : [],
    is_public: row.is_public,
    created_at: row.created_at.toISOString(),
  }));
}

export async function createRoute(
  creatorId: string,
  input: CreateRouteInput
): Promise<RunningRoute> {
  const id = crypto.randomUUID();
  const createdAt = new Date();
  const doc = {
    id,
    creator_id: creatorId,
    title: input.title,
    description: input.description || '',
    distance_km: input.distance_km,
    surface_type: input.surface_type || 'road',
    elevation_gain_m: input.elevation_gain_m || 20,
    location_name: input.location_name,
    waypoints: Array.isArray(input.waypoints) ? input.waypoints : [],
    is_public: input.is_public ?? true,
    created_at: createdAt,
  };

  await routesCollection().insertOne({ ...doc });

  return {
    id: doc.id,
    creator_id: doc.creator_id,
    title: doc.title,
    description: doc.description,
    distance_km: Number(doc.distance_km),
    surface_type: doc.surface_type,
    elevation_gain_m: Number(doc.elevation_gain_m),
    location_name: doc.location_name,
    waypoints: doc.waypoints,
    is_public: doc.is_public,
    created_at: createdAt.toISOString(),
  };
}
