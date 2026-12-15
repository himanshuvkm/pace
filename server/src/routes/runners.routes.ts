import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { getNearbyRunners } from '../services/runners.service';
import { validateQuery } from '../middleware/validate.middleware';
import { nearbyRunnersQuerySchema } from '../schemas/api.schemas';

export const runnersRouter = Router();

runnersRouter.get(
  '/',
  requireAuth,
  validateQuery(nearbyRunnersQuerySchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const query = (req as AuthenticatedRequest & {
        validatedQuery?: {
          mode: 'pace_partner' | 'running_date' | 'both';
          radius: number;
          lat?: number;
          lng?: number;
        };
      }).validatedQuery!;

      const runners = await getNearbyRunners(req.userId!, {
        mode: query.mode,
        radiusKm: query.radius,
        lat: query.lat,
        lng: query.lng,
      });

      res.status(200).json({ runners });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not fetch runners' });
    }
  }
);
