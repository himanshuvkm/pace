import { Router, Request, Response } from 'express';
import {
  registerUser,
  loginUser,
  getUserById,
  loginWithGoogleIdToken,
  updateOnboarding
} from '../services/auth.service';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth.middleware';

export const authRouter = Router();

authRouter.post('/register', async (req: Request, res: Response): Promise<void> => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    res.status(400).json({ error: 'Name, email, and password are required' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }

  try {
    const result = await registerUser(name, email, password);
    res.status(201).json(result);
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Internal server error' });
  }
});

authRouter.post('/login', async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  try {
    const result = await loginUser(email, password);
    res.status(200).json(result);
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Internal server error' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await getUserById(req.userId!);
    res.status(200).json({ user });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Internal server error' });
  }
});

authRouter.post('/google', async (req: Request, res: Response): Promise<void> => {
  const { idToken } = req.body;
  if (!idToken) {
    res.status(400).json({ error: 'Google ID token is required' });
    return;
  }

  try {
    const result = await loginWithGoogleIdToken(idToken);
    res.status(200).json(result);
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Google authentication failed' });
  }
});

authRouter.post('/onboarding', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await updateOnboarding(req.userId!, req.body);
    res.status(200).json({ user });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to complete onboarding' });
  }
});
