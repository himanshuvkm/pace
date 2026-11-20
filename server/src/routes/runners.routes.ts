import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { getNearbyRunners } from '../services/runners.service';

export const runnersRouter = Router();

runnersRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { mode, radius, lat, lng } = req.query;
    const radiusKm = radius ? parseFloat(radius as string) : 10;
    const parsedLat = lat ? parseFloat(lat as string) : undefined;
    const parsedLng = lng ? parseFloat(lng as string) : undefined;

    const runners = await getNearbyRunners(req.userId!, {
      mode: (mode as any) || 'both',
      radiusKm: Number.isFinite(radiusKm) ? radiusKm : 10,
      lat: Number.isFinite(parsedLat) ? parsedLat : undefined,
      lng: Number.isFinite(parsedLng) ? parsedLng : undefined,
    });

    res.status(200).json({ runners });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch runners' });
  }
});
