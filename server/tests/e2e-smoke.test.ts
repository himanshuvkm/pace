import fs from 'fs/promises';
import http from 'http';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import request from 'supertest';
import WebSocket from 'ws';
import { createApp } from '../src/app';
import { closeDb, initDb, safetyTimersCollection } from '../src/db';
import { seedInitialData } from '../src/db/seeds';
import { setupWebSocketServer } from '../src/ws';

describe('End-to-End RunMate Smoke Test', () => {
  let server: http.Server;
  let wss: ReturnType<typeof setupWebSocketServer>;
  let baseUrl: string;
  let wsBaseUrl: string;
  let tempUploadDir: string;

  beforeAll(async () => {
    tempUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pace-e2e-'));
    process.env.UPLOAD_DIR = tempUploadDir;
    process.env.MONGODB_URI = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret-long-enough-for-e2e-smoke';
    await initDb();
    await seedInitialData();

    const app = createApp();
    server = http.createServer(app);
    wss = setupWebSocketServer(server);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
    wsBaseUrl = `ws://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    wss.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDb();
    await fs.rm(tempUploadDir, { recursive: true, force: true });
    delete process.env.UPLOAD_DIR;
  });

  it('executes full runner journey: health -> auth -> avatar -> strava -> discover -> route -> invite -> ws chat -> arrival -> safety timer -> complete -> review & cafe voucher', async () => {
    // 1. Health & readiness
    const readyRes = await request(baseUrl).get('/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.status).toBe('ready');

    // 2. Register & onboard two runners
    const aliceReg = await request(baseUrl).post('/api/auth/register').send({
      name: 'Alice E2E',
      email: 'alice.e2e@runmate.local',
      password: 'password123',
    });
    expect(aliceReg.status).toBe(201);
    const aliceToken = aliceReg.body.token;
    const aliceId = aliceReg.body.user.id;

    const bobReg = await request(baseUrl).post('/api/auth/register').send({
      name: 'Bob E2E',
      email: 'bob.e2e@runmate.local',
      password: 'password123',
    });
    expect(bobReg.status).toBe(201);
    const bobToken = bobReg.body.token;
    const bobId = bobReg.body.user.id;

    await request(baseUrl)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        mode_preference: 'both',
        pace_min_per_km: 5.0,
        preferred_distance_km: 5.0,
        preferred_time_slot: 'morning',
        running_vibe: ['#MorningMiles'],
      });

    await request(baseUrl)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        mode_preference: 'pace_partner',
        pace_min_per_km: 5.1,
        preferred_distance_km: 5.0,
        preferred_time_slot: 'morning',
        running_vibe: ['#NegativeSplits'],
      });

    // 3. Upload avatar thumbnail & sync Strava demo telemetry for Bob
    const pngBuffer = await sharp({
      create: { width: 200, height: 200, channels: 3, background: { r: 16, g: 185, b: 129 } },
    })
      .png()
      .toBuffer();

    const avatarRes = await request(baseUrl)
      .post('/api/users/avatar')
      .set('Authorization', `Bearer ${bobToken}`)
      .attach('avatar', pngBuffer, 'bob.png');
    expect(avatarRes.status).toBe(200);
    expect(avatarRes.body.avatar_thumbnail_url).toBeDefined();

    const stravaRes = await request(baseUrl)
      .post('/api/users/strava/sync')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ demo: true });
    expect(stravaRes.status).toBe(200);
    expect(stravaRes.body.user.strava_verified).toBe(true);

    // 4. Alice discovers Bob with verified Strava badge and avatar thumbnail
    const discoverRes = await request(baseUrl)
      .get('/api/runners?mode=pace_partner&radius=10')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(discoverRes.status).toBe(200);
    const bobCard = discoverRes.body.runners.find((r: any) => r.id === bobId);
    expect(bobCard).toBeDefined();
    expect(bobCard.strava_verified).toBe(true);
    expect(bobCard.avatar_thumbnail_url).toBe(avatarRes.body.avatar_thumbnail_url);

    // 5. Alice creates a custom route and sends rendezvous invite near Nehru Park (Blue Tokai)
    const routeRes = await request(baseUrl)
      .post('/api/routes')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Nehru Dawn 5K',
        location_name: 'Nehru Park, Chanakyapuri',
        waypoints: [
          { lat: 28.598, lng: 77.198, label: 'Gate 2', elevation_m: 215 },
          { lat: 28.602, lng: 77.202, label: 'Turn', elevation_m: 222 },
          { lat: 28.598, lng: 77.198, label: 'Finish', elevation_m: 215 },
        ],
      });
    expect(routeRes.status).toBe(201);

    const inviteRes = await request(baseUrl)
      .post('/api/invites')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        receiver_id: bobId,
        run_mode: 'pace_partner',
        target_date: '2026-12-20',
        target_time: '06:30 AM',
        meeting_spot_name: 'Gate 2, Nehru Park',
        meeting_lat: 28.598,
        meeting_lng: 77.198,
        planned_distance_km: 5.0,
        route_id: routeRes.body.route.id,
        post_run_plan: 'Cold brew at Blue Tokai',
      });
    expect(inviteRes.status).toBe(201);
    const inviteId = inviteRes.body.invite.id;

    // 6. Bob accepts invite
    const acceptRes = await request(baseUrl)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ status: 'accepted' });
    expect(acceptRes.status).toBe(200);

    // 7. Real-time WebSocket chat exchange
    const ws = new WebSocket(`${wsBaseUrl}/ws?token=${encodeURIComponent(aliceToken)}&inviteId=${encodeURIComponent(inviteId)}`);
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => resolve());
      ws.on('error', reject);
    });
    const receivedMsg = await new Promise<any>((resolve) => {
      ws.on('message', (raw) => {
        const parsed = JSON.parse(raw.toString());
        if (parsed.type === 'connected') {
          ws.send(JSON.stringify({ type: 'send_message', content: 'At Gate 2 now!', tempId: 'tmp-1' }));
        } else if (parsed.type === 'new_message') {
          resolve(parsed);
        }
      });
    });
    expect(receivedMsg.message.content).toBe('At Gate 2 now!');
    expect(receivedMsg.message.sender_id).toBe(aliceId);
    ws.close();

    // 8. Geofence arrival check-in & armed safety timer
    const arriveRes = await request(baseUrl)
      .post(`/api/invites/${inviteId}/arrive`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(arriveRes.status).toBe(200);
    expect(arriveRes.body.invite.status).toBe('arrived_at_spot');

    const timerRes = await request(baseUrl)
      .post('/api/safety/timers')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ invite_id: inviteId, duration_minutes: 45 });
    expect(timerRes.status).toBe(201);

    // 9. Complete run -> auto-completes safety timer & issues Blue Tokai QR vouchers
    const completeRes = await request(baseUrl)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ status: 'completed' });
    expect(completeRes.status).toBe(200);

    const timerAfter = await safetyTimersCollection().findOne({ id: timerRes.body.timer.id });
    expect(timerAfter?.status).toBe('completed');

    // 10. Post-run review & cafe QR voucher redemption
    const reviewRes = await request(baseUrl)
      .post(`/api/runs/${inviteId}/review`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ pace_accuracy: 'spot_on', endorsements: ['#Punctual', '#GreatPacer'] });
    expect(reviewRes.status).toBe(201);

    const vouchersRes = await request(baseUrl)
      .get('/api/runs/vouchers')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(vouchersRes.status).toBe(200);
    expect(vouchersRes.body.vouchers.length).toBe(1);

    const redeemRes = await request(baseUrl)
      .post(`/api/runs/vouchers/${vouchersRes.body.vouchers[0].code}/redeem`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(redeemRes.status).toBe(200);
    expect(redeemRes.body.voucher.redeemed).toBe(true);
  });
});
