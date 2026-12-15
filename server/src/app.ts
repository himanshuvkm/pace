import express from 'express';
import cors from 'cors';
import { authRouter } from './routes/auth.routes';
import { runnersRouter } from './routes/runners.routes';
import { invitesRouter } from './routes/invites.routes';
import { chatsRouter } from './routes/chats.routes';
import { routesRouter } from './routes/routes.routes';
import { usersRouter } from './routes/users.routes';
import { runsRouter } from './routes/runs.routes';
import { safetyRouter } from './routes/safety.routes';
import { getUploadsRoot } from './services/avatar.service';

export function createApp() {
  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',').map((origin) => origin.trim()) || true }));
  app.use(express.json({ limit: '1mb' }));
  app.use('/uploads', express.static(getUploadsRoot()));

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'runmate-api' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/runners', runnersRouter);
  app.use('/api/invites', invitesRouter);
  app.use('/api/chats', chatsRouter);
  app.use('/api/routes', routesRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/runs', runsRouter);
  app.use('/api/safety', safetyRouter);

  return app;
}
