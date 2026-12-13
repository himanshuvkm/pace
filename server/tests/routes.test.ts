import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb } from '../src/db';
import { seedInitialData } from '../src/db/seeds';

const SAMPLE_GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="StravaGPX">
  <metadata>
    <name>Lodhi Morning Tempo</name>
    <desc>Fast 3-point loop imported from Strava</desc>
  </metadata>
  <trk>
    <name>Lodhi Morning Tempo</name>
    <trkseg>
      <trkpt lat="28.5930" lon="77.2180"><ele>212.0</ele><name>Gate 1</name></trkpt>
      <trkpt lat="28.5970" lon="77.2210"><ele>221.5</ele></trkpt>
      <trkpt lat="28.5920" lon="77.2240"><ele>215.0</ele></trkpt>
      <trkpt lat="28.5930" lon="77.2180"><ele>224.0</ele><name>Finish</name></trkpt>
    </trkseg>
  </trk>
</gpx>`;

describe('Routes Builder, Elevation Telemetry & GPX Endpoints', () => {
  let app: any;
  let userToken: string;
  let partnerId: string;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret-key-at-least-32-chars';
    await initDb();
    await seedInitialData();
    app = createApp();

    const userRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Route Builder', email: 'builder@test.com', password: 'password123' });
    userToken = userRes.body.token;

    const partnerRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Route Partner', email: 'routepartner@test.com', password: 'password123' });
    partnerId = partnerRes.body.user.id;
  });

  afterAll(async () => {
    await closeDb();
  });

  it('returns seeded routes with elevation profiles and surface breakdown telemetry', async () => {
    const res = await request(app).get('/api/routes');
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(4);

    const nehru = res.body.routes.find((r: any) => r.id === 'route-nehru-park');
    expect(nehru).toBeDefined();
    expect(Array.isArray(nehru.elevation_profile)).toBe(true);
    expect(nehru.elevation_profile.length).toBeGreaterThanOrEqual(4);
    expect(nehru.surface_breakdown.road_pct).toBe(70);
    expect(nehru.surface_breakdown.trail_pct).toBe(10);
  });

  it('creates a custom route from drawn waypoints and computes distance + elevation profile', async () => {
    const res = await request(app)
      .post('/api/routes')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'India Gate Dawn Loop',
        description: 'Custom drawn loop around Rajpath',
        location_name: 'India Gate, New Delhi',
        surface_type: 'Paved road',
        waypoints: [
          { lat: 28.6129, lng: 77.2295, label: 'Start Canopy', elevation_m: 214 },
          { lat: 28.6155, lng: 77.2195, label: 'Turnaround', elevation_m: 222 },
          { lat: 28.6129, lng: 77.2295, label: 'Finish', elevation_m: 216 },
        ],
      });

    expect(res.status).toBe(201);
    const route = res.body.route;
    expect(route.title).toBe('India Gate Dawn Loop');
    expect(route.distance_km).toBeGreaterThan(1.5);
    expect(route.elevation_gain_m).toBe(8);
    expect(route.elevation_profile).toEqual([214, 222, 216]);
    expect(route.surface_breakdown).toEqual({ road_pct: 85, trail_pct: 15, track_pct: 0 });
    expect(route.source).toBe('custom');
  });

  it('imports a GPX file, persists trackpoints, and exports valid GPX XML', async () => {
    const importRes = await request(app)
      .post('/api/routes/import-gpx')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        gpx_xml: SAMPLE_GPX,
        location_name: 'Lodhi Gardens',
        surface_type: 'Crushed stone & trail',
      });

    expect(importRes.status).toBe(201);
    const imported = importRes.body.route;
    expect(imported.title).toBe('Lodhi Morning Tempo');
    expect(imported.source).toBe('gpx');
    expect(imported.waypoints.length).toBe(4);
    expect(imported.distance_km).toBeGreaterThan(1);
    // 212 -> 221.5 (+9.5) -> 215 (0) -> 224 (+9.0) => ~19m
    expect(imported.elevation_gain_m).toBe(19);
    expect(imported.surface_breakdown.trail_pct).toBe(85);

    const exportRes = await request(app).get(`/api/routes/${imported.id}/gpx`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-type']).toContain('application/gpx+xml');
    expect(exportRes.text).toContain('<gpx version="1.1"');
    expect(exportRes.text).toContain('Lodhi Morning Tempo');
    expect(exportRes.text).toContain('<trkpt lat="28.593" lon="77.218">');
  });

  it('rejects malformed GPX payloads', async () => {
    const badRes = await request(app)
      .post('/api/routes/import-gpx')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ gpx_xml: '<not-gpx></not-gpx>' });
    expect(badRes.status).toBe(400);

    const emptyPtsRes = await request(app)
      .post('/api/routes/import-gpx')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ gpx_xml: '<gpx><trk><trkseg><trkpt lat="28.6" lon="77.2"/></trkseg></trk></gpx>' });
    expect(emptyPtsRes.status).toBe(400);
  });

  it('attaches a curated route to a rendezvous invite and returns route summary in inbox', async () => {
    const inviteRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        receiver_id: partnerId,
        run_mode: 'pace_partner',
        target_date: 'This Sunday',
        target_time: '06:30 AM',
        meeting_spot_name: 'Gate 2, Nehru Park',
        meeting_lat: 28.598,
        meeting_lng: 77.198,
        planned_distance_km: 5.2,
        route_id: 'route-nehru-park',
      });
    expect(inviteRes.status).toBe(201);
    expect(inviteRes.body.invite.route_id).toBe('route-nehru-park');

    const inboxRes = await request(app)
      .get('/api/invites?filter=outgoing')
      .set('Authorization', `Bearer ${userToken}`);
    expect(inboxRes.status).toBe(200);
    expect(inboxRes.body.invites[0].route).toEqual({
      id: 'route-nehru-park',
      title: 'Nehru Park Outer Loop',
      distance_km: 5.2,
      location_name: 'Nehru Park, Chanakyapuri',
    });
  });
});
