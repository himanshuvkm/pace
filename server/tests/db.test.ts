import request from 'supertest';
import { createApp } from '../src/app';
import {
  initDb,
  getDb,
  closeDb,
  checkDbHealth,
  usersCollection,
  invitesCollection,
  chatMessagesCollection,
  routesCollection,
  safetyTimersCollection,
} from '../src/db';
import { getAppliedMigrations, runMigrations } from '../src/db/migrations';

describe('Database Adapter, Cloud Pooling & Versioned Migrations', () => {
  beforeAll(() => {
    process.env.MONGODB_URI = 'memory://';
  });

  afterAll(async () => {
    await closeDb();
  });

  it('initializes indexes, connects to MongoDB, and runs migrations idempotently', async () => {
    await initDb();
    const db = await getDb();
    const ping = await db.command({ ping: 1 });
    expect(ping.ok).toBe(1);

    const applied = await getAppliedMigrations();
    expect(applied.map((m) => m.id)).toEqual([
      '001_core_collections_and_indexes',
      '002_post_run_reviews_and_vouchers',
      '003_strava_and_safety_timers',
    ]);

    // Running migrations a second time should be a no-op
    const secondRun = await runMigrations();
    expect(secondRun).toEqual([]);

    const [userIndexes, inviteIndexes, chatIndexes, routeIndexes, safetyIndexes] = await Promise.all([
      usersCollection().indexes(),
      invitesCollection().indexes(),
      chatMessagesCollection().indexes(),
      routesCollection().indexes(),
      safetyTimersCollection().indexes(),
    ]);

    expect(userIndexes.some((idx) => idx.name === 'email_1')).toBe(true);
    expect(inviteIndexes.some((idx) => idx.name === 'id_1')).toBe(true);
    expect(chatIndexes.some((idx) => idx.name === 'invite_id_1_sent_at_1')).toBe(true);
    expect(routeIndexes.some((idx) => idx.name === 'is_public_1_created_at_-1')).toBe(true);
    expect(safetyIndexes.some((idx) => idx.name === 'user_id_1_status_1_created_at_-1')).toBe(true);
  });

  it('reports DB health and exposes /health and /ready endpoints', async () => {
    const health = await checkDbHealth();
    expect(health.ok).toBe(true);
    expect(health.mode).toBe('memory');
    expect(typeof health.latencyMs).toBe('number');

    const app = createApp();
    const healthRes = await request(app).get('/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');

    const readyRes = await request(app).get('/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.status).toBe('ready');
    expect(readyRes.body.db.ok).toBe(true);
  });
});
