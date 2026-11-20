import { Router, type Request, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { createRoute, getRoutes } from '../services/routes.service';

export const routesRouter = Router();

routesRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const routes = await getRoutes();
    res.status(200).json({ routes });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Could not fetch routes' });
  }
});

routesRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { title, description, distance_km, surface_type, elevation_gain_m, location_name, waypoints, is_public } = req.body || {};
  if (!title || !distance_km || !location_name) {
    res.status(400).json({ error: 'Title, distance_km, and location_name are required' });
    return;
  }

  try {
    const route = await createRoute(req.userId!, {
      title,
      description,
      distance_km: Number(distance_km),
      surface_type,
      elevation_gain_m: Number(elevation_gain_m) || 0,
      location_name,
      waypoints,
      is_public,
    });
    res.status(201).json({ route });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Could not create route' });
  }
});
