import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { getPublicRunnerProfile, updateUserProfile, updateUserPushToken } from '../services/users.service';
import { disconnectStrava, syncStravaActivities } from '../services/strava.service';

export const usersRouter = Router();

usersRouter.post('/strava/sync', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await syncStravaActivities(req.userId!, req.body || {});
    res.status(200).json(result);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not sync Strava activities' });
  }
});

usersRouter.delete('/strava', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = await disconnectStrava(req.userId!);
    res.status(200).json({ user });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not disconnect Strava' });
  }
});

usersRouter.post('/push-token', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { push_token } = req.body || {};
  if (!push_token || typeof push_token !== 'string') {
    res.status(400).json({ error: 'Valid push_token string is required' });
    return;
  }
  try {
    const user = await updateUserPushToken(req.userId!, push_token);
    res.status(200).json({ success: true, user });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not update push token' });
  }
});

usersRouter.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = await updateUserProfile(req.userId!, req.body || {});
    res.status(200).json({ user });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not update profile' });
  }
});

usersRouter.get('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const runner = await getPublicRunnerProfile(userId);
    res.status(200).json({ runner });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.message || 'Could not fetch profile' });
  }
});
