import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb, usersCollection } from '../src/db';
import { calculatePaceScore, haversineDistanceKm } from '../src/services/runners.service';

describe('Runners & Discovery Endpoints', () => {
  let app: any;
  let userToken: string;
  let userId: string;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'memory://';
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

    const now = new Date();
    await usersCollection().insertMany([
      {
        id: 'runner-pace-near',
        email: 'pace@test.com',
        password_hash: null,
        name: 'Fast Partner',
        avatar_url: null,
        auth_provider: 'local',
        google_id: null,
        onboarding_completed: true,
        bio: '',
        gender: '',
        mode_preference: 'pace_partner',
        pace_min_per_km: 5.15,
        preferred_distance_km: 6.0,
        preferred_time_slot: 'morning',
        running_vibe: [],
        streak_count: 1,
        last_lat: 28.6217,
        last_lng: 77.2100,
        emergency_contact: '',
        push_token: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'runner-date-near',
        email: 'date@test.com',
        password_hash: null,
        name: 'Social Partner',
        avatar_url: null,
        auth_provider: 'local',
        google_id: null,
        onboarding_completed: true,
        bio: '',
        gender: '',
        mode_preference: 'running_date',
        pace_min_per_km: 5.50,
        preferred_distance_km: 4.0,
        preferred_time_slot: 'morning',
        running_vibe: [],
        streak_count: 1,
        last_lat: 28.6180,
        last_lng: 77.2120,
        emergency_contact: '',
        push_token: null,
        created_at: now,
        updated_at: now,
      },
      {
        id: 'runner-far',
        email: 'far@test.com',
        password_hash: null,
        name: 'Far Runner',
        avatar_url: null,
        auth_provider: 'local',
        google_id: null,
        onboarding_completed: true,
        bio: '',
        gender: '',
        mode_preference: 'both',
        pace_min_per_km: 5.0,
        preferred_distance_km: 5.0,
        preferred_time_slot: 'morning',
        running_vibe: [],
        streak_count: 1,
        last_lat: 29.5000,
        last_lng: 78.5000,
        emergency_contact: '',
        push_token: null,
        created_at: now,
        updated_at: now,
      },
    ]);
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
    expect(pacePartner.last_lat).toBe(28.62);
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

  it('omits location coordinates from public profiles', async () => {
    const response = await request(app).get('/api/users/runner-pace-near')
      .set('Authorization', `Bearer ${userToken}`).expect(200);
    expect(Object.keys(response.body.runner)).not.toContain('last_lat');
    expect(Object.keys(response.body.runner)).not.toContain('last_lng');
  });

  it('hides blocked profiles when requested directly', async () => {
    await request(app).post('/api/safety/block')
      .set('Authorization', `Bearer ${userToken}`).send({target:'runner-pace-near'}).expect(200);
    await request(app).get('/api/users/runner-pace-near')
      .set('Authorization', `Bearer ${userToken}`).expect(403);
  });
});
