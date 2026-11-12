import { Router, type Request, type Response } from 'express';

import { AuthError, loginUser, loginWithGoogleIdToken, registerUser, getUserById, updateOnboarding, type OnboardingInput } from '../services/auth.service';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';

export const authRouter = Router();

authRouter.post('/register', async (req: Request, res: Response) => {
  const body = asRecord(req.body);
  const { name, email, password } = body;
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80 ||
      typeof email !== 'string' || !isEmail(email) || typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password, 'utf8') > 72) {
    res.status(400).json({ error: 'Enter a valid name and email, and a password of at least 6 characters (maximum 72 bytes)' });
    return;
  }
  try {
    res.status(201).json(await registerUser(name, email, password));
  } catch (error) {
    sendError(res, error, 'Could not create account');
  }
});

authRouter.post('/login', async (req: Request, res: Response) => {
  const body = asRecord(req.body);
  if (typeof body.email !== 'string' || !isEmail(body.email) || typeof body.password !== 'string' || !body.password) {
    res.status(400).json({ error: 'A valid email and password are required' });
    return;
  }
  try {
    res.status(200).json(await loginUser(body.email, body.password));
  } catch (error) {
    sendError(res, error, 'Could not sign in');
  }
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    res.status(200).json({ user: await getUserById(req.userId!) });
  } catch (error) {
    sendError(res, error, 'Could not load profile');
  }
});

authRouter.post('/google', async (req: Request, res: Response) => {
  const idToken = asRecord(req.body).idToken;
  if (typeof idToken !== 'string' || idToken.length < 10 || idToken.length > 10_000) {
    res.status(400).json({ error: 'Google ID token is required' });
    return;
  }
  try {
    res.status(200).json(await loginWithGoogleIdToken(idToken));
  } catch (error) {
    sendError(res, error, 'Google authentication failed');
  }
});

authRouter.post('/onboarding', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const input = parseOnboarding(req.body);
  if (!input) {
    res.status(400).json({ error: 'Onboarding details are invalid' });
    return;
  }
  try {
    res.status(200).json({ user: await updateOnboarding(req.userId!, input) });
  } catch (error) {
    sendError(res, error, 'Could not save onboarding details');
  }
});

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function isEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function parseOnboarding(value: unknown): OnboardingInput | null {
  const body = asRecord(value);
  const modes = ['pace_partner', 'running_date', 'both'];
  const timeSlots = ['morning', 'evening', 'flexible'];
  const vibes = body.running_vibe ?? [];
  if (typeof body.mode_preference !== 'string' || !modes.includes(body.mode_preference) ||
      typeof body.pace_min_per_km !== 'number' || !Number.isFinite(body.pace_min_per_km) || body.pace_min_per_km < 2 || body.pace_min_per_km > 20 ||
      typeof body.preferred_distance_km !== 'number' || !Number.isFinite(body.preferred_distance_km) || body.preferred_distance_km < 1 || body.preferred_distance_km > 100 ||
      typeof body.preferred_time_slot !== 'string' || !timeSlots.includes(body.preferred_time_slot) ||
      !Array.isArray(vibes) || vibes.length > 10 || !vibes.every((item) => typeof item === 'string' && item.length <= 40)) return null;

  return {
    mode_preference: body.mode_preference as OnboardingInput['mode_preference'],
    pace_min_per_km: body.pace_min_per_km,
    preferred_distance_km: body.preferred_distance_km,
    preferred_time_slot: body.preferred_time_slot as OnboardingInput['preferred_time_slot'],
    running_vibe: vibes as string[],
  };
}

function sendError(res: Response, error: unknown, fallback: string): void {
  if (error instanceof AuthError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(fallback, error);
  res.status(500).json({ error: fallback });
}
