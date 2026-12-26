import {passwordRouter} from './password.routes';
import { Router, type Request, type Response } from 'express';

import {
  AuthError,
  loginUser,
  loginWithGoogleIdToken,
  registerUser,
  getUserById,
  updateOnboarding,
  type OnboardingInput,
} from '../services/auth.service';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import {
  googleAuthSchema,
  loginSchema,
  onboardingSchema,
  registerSchema,
} from '../schemas/api.schemas';

export const authRouter = Router();
authRouter.use(passwordRouter);

authRouter.post('/register', validateBody(registerSchema), async (req: Request, res: Response) => {
  const { name, email, password } = req.body;
  try {
    res.status(201).json(await registerUser(name, email, password));
  } catch (error) {
    sendError(res, error, 'Could not create account');
  }
});

authRouter.post('/login', validateBody(loginSchema), async (req: Request, res: Response) => {
  const { email, password } = req.body;
  try {
    res.status(200).json(await loginUser(email, password));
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

authRouter.post('/google', validateBody(googleAuthSchema), async (req: Request, res: Response) => {
  const { idToken } = req.body;
  try {
    res.status(200).json(await loginWithGoogleIdToken(idToken));
  } catch (error) {
    sendError(res, error, 'Google authentication failed');
  }
});

authRouter.post(
  '/onboarding',
  requireAuth,
  validateBody(onboardingSchema),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      res.status(200).json({ user: await updateOnboarding(req.userId!, req.body as OnboardingInput) });
    } catch (error) {
      sendError(res, error, 'Could not save onboarding details');
    }
  }
);

function sendError(res: Response, error: unknown, fallback: string): void {
  if (error instanceof AuthError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(fallback, error);
  res.status(500).json({ error: fallback });
}
