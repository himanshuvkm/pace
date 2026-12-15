import dotenv from 'dotenv';
dotenv.config();

import http from 'http';
import { createApp } from './app';
import { initDb } from './db';
import { seedInitialData } from './db/seeds';
import { assertAuthConfig } from './services/auth.service';
import { setupWebSocketServer } from './ws';
import { startSafetyTimerSweeper } from './services/safety.service';

const PORT = Number(process.env.PORT) || 4000;

async function start() {
  assertAuthConfig();
  await initDb();
  await seedInitialData();
  const app = createApp();
  const server = http.createServer(app);
  setupWebSocketServer(server);
  startSafetyTimerSweeper();

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[RunMate Server] Listening on http://0.0.0.0:${PORT} (HTTP & WebSockets)`);
  });
}

start().catch((err) => {
  console.error('[RunMate Server] Fatal startup error:', err);
  process.exit(1);
});
