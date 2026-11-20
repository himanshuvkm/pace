import { Router, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { getPublicRunnerProfile, updateUserProfile } from '../services/users.service';

export const usersRouter = Router();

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
