import express, { type NextFunction, type Request, type Response } from 'express';
import { authRouter } from './routes/auth.routes';
import { runnersRouter } from './routes/runners.routes';
import { invitesRouter } from './routes/invites.routes';
import { chatsRouter } from './routes/chats.routes';
import { routesRouter } from './routes/routes.routes';
import { avatarRouter, usersRouter } from './routes/users.routes';
import { runsRouter } from './routes/runs.routes';
import { safetyRouter } from './routes/safety.routes';
import { getUploadsRoot } from './services/avatar.service';
import { checkDbHealth } from './db';
import {
  buildCorsMiddleware,
  buildHelmetMiddleware,
  createApiRateLimiter,
  createAuthRateLimiter,
} from './middleware/security.middleware';

export function createApp(options?: { apiMaxRequests?: number; authMaxRequests?: number }) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(buildHelmetMiddleware());
  app.use(buildCorsMiddleware());
  app.use('/uploads', express.static(getUploadsRoot()));
  app.use('/api', createApiRateLimiter(options?.apiMaxRequests ? { max: options.apiMaxRequests } : undefined));

  // Authenticate photo uploads before parsing their larger base64 request body.
  app.use('/api/users', avatarRouter);
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'runmate-api',
      uptimeSec: Math.round(process.uptime()),
    });
  });

  app.get('/ready', async (_req, res) => {
    const dbHealth = await checkDbHealth();
    if (!dbHealth.ok) {
      res.status(503).json({ status: 'not_ready', db: dbHealth });
      return;
    }
    res.status(200).json({ status: 'ready', db: dbHealth });
  });

  app.use('/api/auth', createAuthRateLimiter(options?.authMaxRequests ? { max: options.authMaxRequests } : undefined), authRouter);
  app.use('/api/runners', runnersRouter);
  app.use('/api/invites', invitesRouter);
  app.use('/api/chats', chatsRouter);
  app.use('/api/routes', routesRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/runs', runsRouter);
  app.use('/api/safety', safetyRouter);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 500;
    const message = err instanceof Error ? err.message : 'Internal server error';
    if (status >= 500 && process.env.NODE_ENV !== 'test') {
      console.error('[RunMate API Error]', err);
    }
    res.status(status).json({ error: status >= 500 && process.env.NODE_ENV === 'production' ? 'Internal server error' : message });
  });

  return app;
}
