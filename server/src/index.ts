import dotenv from 'dotenv';
dotenv.config();

import http from 'http';
import { createApp } from './app';
import { closeDb, initDb } from './db';
import { seedInitialData } from './db/seeds';
import { assertAuthConfig } from './services/auth.service';
import { setupWebSocketServer } from './ws';
import { startSafetyTimerSweeper } from './services/safety.service';

const PORT = Number(process.env.PORT) || 4000;

async function start() {
  assertAuthConfig();
  await initDb();
  if (process.env.NODE_ENV !== 'production' && process.env.SEED_DEMO_DATA === 'true') {
    await seedInitialData();
  }
  const app = createApp();
  const server = http.createServer(app);
  const wss = setupWebSocketServer(server);
  const stopSweeper = startSafetyTimerSweeper();

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[RunMate Server] Listening on http://0.0.0.0:${PORT} (HTTP & WebSockets)`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[RunMate Server] Received ${signal}, shutting down gracefully...`);
    stopSweeper();
    wss.close();
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await closeDb();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('[RunMate Server] Fatal startup error:', err);
  process.exit(1);
});
