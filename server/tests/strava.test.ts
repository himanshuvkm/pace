import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb, usersCollection } from '../src/db';
import { computeStravaTelemetry, type StravaActivity } from '../src/services/strava.service';

describe('Strava OAuth & Activity Telemetry Sync', () => {
  let app: any;
  let userToken: string;
  let userId: string;
  const originalFetch = global.fetch;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret-long-enough-for-security';
    await initDb();
    app = createApp();

    const regRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Strava Runner', email: 'strava@test.com', password: 'password123' });
    userToken = regRes.body.token;
    userId = regRes.body.user.id;

    await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        mode_preference: 'pace_partner',
        pace_min_per_km: 5.5,
        preferred_distance_km: 8.0,
        preferred_time_slot: 'morning',
        running_vibe: ['#MarathonTraining'],
      });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    delete process.env.STRAVA_CLIENT_ID;
    delete process.env.STRAVA_CLIENT_SECRET;
  });

  afterAll(async () => {
    await closeDb();
  });

  it('computes verified pace, longest run, and 5K/10K bests from running activities', () => {
    const activities: StravaActivity[] = [
      { id: 1, type: 'Run', sport_type: 'Run', distance: 5000, moving_time: 1350 }, // 4.50 min/km, 5K = 1350s
      { id: 2, type: 'Run', sport_type: 'Run', distance: 10000, moving_time: 2800 }, // 4.67 min/km, 10K = 2800s
      { id: 3, type: 'Ride', sport_type: 'Ride', distance: 40000, moving_time: 4500 }, // Ignored (cycling)
      { id: 4, type: 'Run', sport_type: 'TrailRun', distance: 15000, moving_time: 4500 }, // 5.00 min/km
    ];

    const stats = computeStravaTelemetry(activities);
    expect(stats.activities_synced).toBe(3);
    expect(stats.longest_run_km).toBe(15);
    expect(stats.total_distance_km).toBe(30);
    expect(stats.best_5k_sec).toBe(1350);
    expect(stats.best_10k_sec).toBe(2800);
    // 30 km in (1350 + 2800 + 4500) = 8650 sec = 144.1667 min => 4.81 min/km
    expect(stats.verified_avg_pace_min_per_km).toBe(4.81);
  });

  it('throws 400 when Strava account has no running activities', () => {
    expect(() =>
      computeStravaTelemetry([{ id: 1, type: 'Swim', distance: 1000, moving_time: 1200 }])
    ).toThrow('No recent running activities found');
  });

  it('exchanges OAuth code via Strava API and marks athlete as verified', async () => {
    process.env.STRAVA_CLIENT_ID = 'strava-client-123';
    process.env.STRAVA_CLIENT_SECRET = 'strava-secret-xyz';

    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const target = String(url);
      if (target.includes('strava.com/oauth/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'strava-access-token-abc',
            athlete: { id: 887766 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target.includes('athlete/activities')) {
        return new Response(
          JSON.stringify([
            { id: 101, type: 'Run', sport_type: 'Run', distance: 5000, moving_time: 1400 },
            { id: 102, type: 'Run', sport_type: 'Run', distance: 10500, moving_time: 3150 },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ id: 887766 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const res = await request(app)
      .post('/api/users/strava/sync')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ code: 'oauth-auth-code-123', redirect_uri: 'pace://redirect' });

    expect(res.status).toBe(200);
    expect(res.body.user.strava_verified).toBe(true);
    expect(res.body.user.strava_athlete_id).toBe('887766');
    expect(res.body.strava_stats.activities_synced).toBe(2);
    expect(res.body.strava_stats.longest_run_km).toBe(10.5);
    expect(res.body.strava_stats.best_5k_sec).toBe(1400);
    expect(res.body.strava_stats.best_10k_sec).toBe(3000);
    expect(res.body.user.pace_min_per_km).toBe(res.body.strava_stats.verified_avg_pace_min_per_km);

    // Verify exposed on nearby runners endpoint
    const peerRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Peer Runner', email: 'peer-strava@test.com', password: 'password123' });
    await usersCollection().updateOne(
      { id: peerRes.body.user.id },
      { $set: { onboarding_completed: true, last_lat: 28.6139, last_lng: 77.2090 } }
    );

    const nearbyRes = await request(app)
      .get('/api/runners?radius=10')
      .set('Authorization', `Bearer ${peerRes.body.token}`);
    expect(nearbyRes.status).toBe(200);
    const verifiedRunner = nearbyRes.body.runners.find((r: any) => r.id === userId);
    expect(verifiedRunner).toBeDefined();
    expect(verifiedRunner.strava_verified).toBe(true);
    expect(verifiedRunner.strava_stats.longest_run_km).toBe(10.5);
  });

  it('supports disconnecting Strava verification', async () => {
    const res = await request(app)
      .delete('/api/users/strava')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.user.strava_verified).toBe(false);
    expect(res.body.user.strava_stats).toBeNull();
  });
});
