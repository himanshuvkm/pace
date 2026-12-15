import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import {
  acknowledgeSafetyTimer,
  cancelSafetyTimer,
  getActiveSafetyTimer,
  startSafetyTimer,
} from '../services/safety.service';
import { validateBody } from '../middleware/validate.middleware';
import { startSafetyTimerSchema } from '../schemas/api.schemas';

export const safetyRouter = Router();

safetyRouter.get('/timers/active', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const timer = await getActiveSafetyTimer(req.userId!);
    res.status(200).json({ timer });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch safety timer' });
  }
});

safetyRouter.post(
  '/timers',
  requireAuth,
  validateBody(startSafetyTimerSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const timer = await startSafetyTimer(req.userId!, req.body);
      res.status(201).json({ timer });
    } catch (error: any) {
      res.status(error.status || 500).json({ error: error.message || 'Could not start safety timer' });
    }
  }
);

safetyRouter.post('/timers/:id/acknowledge', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const timerId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const timer = await acknowledgeSafetyTimer(req.userId!, timerId);
    res.status(200).json({ timer });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not acknowledge safety timer' });
  }
});

safetyRouter.post('/timers/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const timerId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const timer = await cancelSafetyTimer(req.userId!, timerId);
    res.status(200).json({ timer });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not cancel safety timer' });
  }
});
