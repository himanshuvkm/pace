import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb, query } from '../src/db';
import { calculatePaceScore, haversineDistanceKm } from '../src/services/runners.service';

describe('Runners & Discovery Endpoints', () => {
  let app: any;
  let userToken: string;
  let userId: string;

  beforeAll(async () => {
    process.env.DATABASE_DIR = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret';
    await initDb();
    app = createApp();

    // Create primary user
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'User One', email: 'user1@test.com', password: 'password123' });
    userToken = res.body.token;
    userId = res.body.user.id;

    // Complete onboarding for User One (Pace 5.0 min/km, lat 28.6139, lng 77.2090)
    await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        mode_preference: 'both',
        pace_min_per_km: 5.0,
        preferred_distance_km: 5.0,
        preferred_time_slot: 'morning',
        running_vibe: ['#MorningMiles'],
      });

    // Create a nearby Pace Partner (Pace 5.15 min/km => delta 0.15 => score 97%)
    await query(
      `INSERT INTO users (
        id, email, name, onboarding_completed, mode_preference,
        pace_min_per_km, preferred_distance_km, preferred_time_slot,
        last_lat, last_lng, auth_provider
      ) VALUES ($1, $2, $3, true, 'pace_partner', 5.15, 6.0, 'morning', 28.6200, 77.2100, 'local')`,
      ['runner-pace-near', 'pace@test.com', 'Fast Partner']
    );

    // Create a nearby Running Date (Pace 5.5 min/km => delta 0.5 => score 90%)
    await query(
      `INSERT INTO users (
        id, email, name, onboarding_completed, mode_preference,
        pace_min_per_km, preferred_distance_km, preferred_time_slot,
        last_lat, last_lng, auth_provider
      ) VALUES ($1, $2, $3, true, 'running_date', 5.50, 4.0, 'morning', 28.6180, 77.2120, 'local')`,
      ['runner-date-near', 'date@test.com', 'Social Partner']
    );

    // Create a faraway runner (>50km away)
    await query(
      `INSERT INTO users (
        id, email, name, onboarding_completed, mode_preference,
        pace_min_per_km, preferred_distance_km, preferred_time_slot,
        last_lat, last_lng, auth_provider
      ) VALUES ($1, $2, $3, true, 'both', 5.0, 5.0, 'morning', 29.5000, 78.5000, 'local')`,
      ['runner-far', 'far@test.com', 'Far Runner']
    );
  });

  afterAll(async () => {
    await closeDb();
  });

  it('calculates pace compatibility score according to mathematical curve', () => {
    // Delta 0 -> 100%
    expect(calculatePaceScore(5.0, 5.0)).toBe(100);
    // Delta 0.25 (15s) -> 95%
    expect(calculatePaceScore(5.0, 5.25)).toBe(95);
    // Delta 1.0 (60s) -> 80%
    expect(calculatePaceScore(5.0, 6.0)).toBe(80);
    // Delta 3.0 (large mismatch) -> clamped to 50%
    expect(calculatePaceScore(5.0, 8.5)).toBe(50);
  });

  it('calculates spherical haversine distance correctly', () => {
    // Distance between 28.6139, 77.2090 and 28.6200, 77.2100 is ~0.7 km
    const dist = haversineDistanceKm(28.6139, 77.2090, 28.6200, 77.2100);
    expect(dist).toBeGreaterThan(0.5);
    expect(dist).toBeLessThan(1.2);
  });

  it('fetches nearby runners within radius and calculates match scores', async () => {
    const res = await request(app)
      .get('/api/runners?radius=10')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.runners)).toBe(true);

    // Should include nearby runners, exclude far runner, and exclude self
    const ids = res.body.runners.map((r: any) => r.id);
    expect(ids).toContain('runner-pace-near');
    expect(ids).toContain('runner-date-near');
    expect(ids).not.toContain('runner-far');
    expect(ids).not.toContain(userId);

    // Check match scores and distances are computed
    const pacePartner = res.body.runners.find((r: any) => r.id === 'runner-pace-near');
    expect(pacePartner.match_score).toBe(97);
    expect(pacePartner.distance_km).toBeLessThan(5);
  });

  it('filters runners by athletic mode preference (pace_partner vs running_date)', async () => {
    // Athletic mode should only return pace_partner or both
    const paceRes = await request(app)
      .get('/api/runners?mode=pace_partner&radius=10')
      .set('Authorization', `Bearer ${userToken}`);
    expect(paceRes.status).toBe(200);
    const paceIds = paceRes.body.runners.map((r: any) => r.id);
    expect(paceIds).toContain('runner-pace-near');
    expect(paceIds).not.toContain('runner-date-near');

    // Social mode should only return running_date or both
    const dateRes = await request(app)
      .get('/api/runners?mode=running_date&radius=10')
      .set('Authorization', `Bearer ${userToken}`);
    expect(dateRes.status).toBe(200);
    const dateIds = dateRes.body.runners.map((r: any) => r.id);
    expect(dateIds).toContain('runner-date-near');
    expect(dateIds).not.toContain('runner-pace-near');
  });
});
