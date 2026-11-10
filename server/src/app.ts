import express from 'express';
import cors from 'cors';
import { authRouter } from './routes/auth.routes';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'runmate-api' });
  });

  app.use('/api/auth', authRouter);

  return app;
}
