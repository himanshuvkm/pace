import { Router, type Request, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import {
  createRoute,
  getRouteById,
  getRoutes,
  importGpxRoute,
  serializeRouteToGpx,
} from '../services/routes.service';

export const routesRouter = Router();

routesRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const routes = await getRoutes();
    res.status(200).json({ routes });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch routes' });
  }
});

routesRouter.get('/:id', async (req: Request, res: Response) => {
  try {
    const routeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const route = await getRouteById(routeId);
    res.status(200).json({ route });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch route' });
  }
});

routesRouter.get('/:id/gpx', async (req: Request, res: Response) => {
  try {
    const routeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const route = await getRouteById(routeId);
    const gpxXml = serializeRouteToGpx(route);
    res.setHeader('Content-Type', 'application/gpx+xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${route.id}.gpx"`);
    res.status(200).send(gpxXml);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not export GPX' });
  }
});

routesRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const {
    title,
    description,
    distance_km,
    surface_type,
    surface_breakdown,
    elevation_gain_m,
    elevation_profile,
    location_name,
    waypoints,
    is_public,
  } = req.body || {};

  const hasWaypoints = Array.isArray(waypoints) && waypoints.length >= 2;
  if (!title || !location_name || (!distance_km && !hasWaypoints)) {
    res.status(400).json({ error: 'Title, location_name, and either distance_km or >= 2 waypoints are required' });
    return;
  }

  try {
    const route = await createRoute(req.userId!, {
      title,
      description,
      distance_km: distance_km !== undefined ? Number(distance_km) : undefined,
      surface_type,
      surface_breakdown,
      elevation_gain_m: elevation_gain_m !== undefined ? Number(elevation_gain_m) : undefined,
      elevation_profile: Array.isArray(elevation_profile) ? elevation_profile : undefined,
      location_name,
      waypoints,
      is_public,
    });
    res.status(201).json({ route });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not create route' });
  }
});

routesRouter.post('/import-gpx', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { gpx_xml, title, description, surface_type, surface_breakdown, location_name, is_public } =
    req.body || {};

  if (!gpx_xml || typeof gpx_xml !== 'string') {
    res.status(400).json({ error: 'gpx_xml string is required' });
    return;
  }

  try {
    const route = await importGpxRoute(req.userId!, {
      gpx_xml,
      title,
      description,
      surface_type,
      surface_breakdown,
      location_name,
      is_public,
    });
    res.status(201).json({ route });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not import GPX route' });
  }
});
