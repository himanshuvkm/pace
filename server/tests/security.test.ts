import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb } from '../src/db';

describe('API Security, Rate Limiting & Zod Validation', () => {
  let app: any;
  let userToken: string;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret-long-enough-for-security';
    process.env.CORS_ORIGIN = 'https://app.runmate.local,http://localhost:8081';
    await initDb();
    app = createApp();

    const regRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Sec Runner', email: 'security@test.com', password: 'password123' });
    userToken = regRes.body.token;
  });

  afterAll(async () => {
    delete process.env.CORS_ORIGIN;
    delete process.env.ENABLE_RATE_LIMIT_IN_TEST;
    await closeDb();
  });

  it('sets Helmet security headers on API responses', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
  });

  it('enforces CORS_ORIGIN allowlist for browser origins', async () => {
    const allowedRes = await request(app)
      .get('/health')
      .set('Origin', 'https://app.runmate.local');
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers['access-control-allow-origin']).toBe('https://app.runmate.local');

    const blockedRes = await request(app)
      .get('/health')
      .set('Origin', 'https://evil-phishing.example.com');
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error).toContain('CORS');
  });

  it('validates request bodies and query params with Zod schemas', async () => {
    // Invalid profile coordinates
    const badProfile = await request(app)
      .patch('/api/users/profile')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ last_lat: 200, pace_min_per_km: 1 });
    expect(badProfile.status).toBe(400);
    expect(badProfile.body.issues).toBeDefined();

    // Invalid runners query mode
    const badRunnersQuery = await request(app)
      .get('/api/runners?mode=invalid_mode')
      .set('Authorization', `Bearer ${userToken}`);
    expect(badRunnersQuery.status).toBe(400);

    // Invalid safety timer duration (> 480)
    const badTimer = await request(app)
      .post('/api/safety/timers')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ duration_minutes: 999 });
    expect(badTimer.status).toBe(400);

    // Invalid route missing waypoints and distance_km
    const badRoute = await request(app)
      .post('/api/routes')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ title: 'Broken Route', location_name: 'Delhi' });
    expect(badRoute.status).toBe(400);

    // Invalid invite status
    const badInviteStatus = await request(app)
      .patch('/api/invites/nonexistent/status')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ status: 'hacked' });
    expect(badInviteStatus.status).toBe(400);
  });

  it('rate limits excessive requests with 429 Too Many Requests', async () => {
    process.env.ENABLE_RATE_LIMIT_IN_TEST = 'true';
    const limitedApp = createApp({ apiMaxRequests: 10, authMaxRequests: 2 });

    const first = await request(limitedApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'pw' });
    expect(first.status).toBe(401);

    const second = await request(limitedApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'pw' });
    expect(second.status).toBe(401);

    const third = await request(limitedApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'pw' });
    expect(third.status).toBe(429);
    expect(third.body.error).toContain('Too many authentication attempts');
    expect(third.headers['ratelimit-limit']).toBeDefined();

    delete process.env.ENABLE_RATE_LIMIT_IN_TEST;
  });
});
