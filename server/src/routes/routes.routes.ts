import { Router, type Request, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import {
  createRoute,
  getRouteById,
  getRoutes,
  importGpxRoute,
  serializeRouteToGpx,
} from '../services/routes.service';
import { validateBody } from '../middleware/validate.middleware';
import { createRouteSchema, importGpxSchema } from '../schemas/api.schemas';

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

routesRouter.post(
  '/',
  requireAuth,
  validateBody(createRouteSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const route = await createRoute(req.userId!, req.body);
      res.status(201).json({ route });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not create route' });
    }
  }
);

routesRouter.post(
  '/import-gpx',
  requireAuth,
  validateBody(importGpxSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const route = await importGpxRoute(req.userId!, req.body);
      res.status(201).json({ route });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not import GPX route' });
    }
  }
);
