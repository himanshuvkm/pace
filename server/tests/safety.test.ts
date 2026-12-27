import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb, safetyTimersCollection, usersCollection } from '../src/db';
import { processOverdueSafetyTimers } from '../src/services/safety.service';

describe('Automated Safety Beacon Timers (Dead-Man Switch)', () => {
  let app: any;
  let userToken: string;
  let userId: string;
  let partnerToken: string;
  let partnerId: string;
  const originalFetch = global.fetch;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret-long-enough-for-security';
    await initDb();
    app = createApp();

    const userRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Maya Runner', email: 'maya-safety@test.com', password: 'password123' });
    userToken = userRes.body.token;
    userId = userRes.body.user.id;

    await usersCollection().updateOne(
      { id: userId },
      {
        $set: {
          emergency_contact: '+919988776655',
          push_token: 'ExponentPushToken[test-safety-token]',
          last_lat: 28.598,
          last_lng: 77.198,
        },
      }
    );

    const partnerRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Rohan Partner', email: 'rohan-safety@test.com', password: 'password123' });
    partnerToken = partnerRes.body.token;
    partnerId = partnerRes.body.user.id;
  });

  beforeEach(() => {
    process.env.SAFETY_DISPATCH_WEBHOOK_URL = 'https://alerts.example.test';
  });

  afterEach(() => {
    delete process.env.SAFETY_DISPATCH_WEBHOOK_URL;
    global.fetch = originalFetch;
  });

  afterAll(async () => {
    await closeDb();
  });

  it('starts a safety timer with 30m default grace period and allows acknowledging safety', async () => {
    const startRes = await request(app)
      .post('/api/safety/timers')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        duration_minutes: 45,
        partner_name: 'Rohan Partner',
        meeting_spot: 'Nehru Park Gate 2',
      });

    expect(startRes.status).toBe(201);
    expect(startRes.body.timer.duration_minutes).toBe(45);
    expect(startRes.body.timer.grace_minutes).toBe(30);
    expect(startRes.body.timer.status).toBe('active');
    expect(startRes.body.timer.emergency_contact).toBe('+919988776655');

    const activeRes = await request(app)
      .get('/api/safety/timers/active')
      .set('Authorization', `Bearer ${userToken}`);
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.timer.id).toBe(startRes.body.timer.id);

    const ackRes = await request(app)
      .post(`/api/safety/timers/${startRes.body.timer.id}/acknowledge`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.timer.status).toBe('acknowledged');

    const afterAck = await request(app)
      .get('/api/safety/timers/active')
      .set('Authorization', `Bearer ${userToken}`);
    expect(afterAck.body.timer).toBeNull();
  });

  it('triggers "Are you safe?" push alert after duration and emergency dispatch after grace period', async () => {
    const pushCalls: Array<{ title: string; body: string }> = [];
    global.fetch = jest.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.body && typeof init.body === 'string') {
        const parsed = JSON.parse(init.body);
        if (parsed.title) pushCalls.push({ title: parsed.title, body: parsed.body });
      }
      return new Response(JSON.stringify({ data: { status: 'ok' } }), { status: 200 });
    }) as typeof fetch;

    const startRes = await request(app)
      .post('/api/safety/timers')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        duration_minutes: 30,
        grace_minutes: 30,
        partner_name: 'Rohan Partner',
        meeting_spot: 'Lodhi Gardens',
        lat: 28.5931,
        lng: 77.2197,
      });

    const timerId = startRes.body.timer.id;
    const expiresAt = new Date(startRes.body.timer.expires_at);
    const graceExpiresAt = new Date(startRes.body.timer.grace_expires_at);

    // Step 1: Run expires (before grace expires) -> alerted + "Are you safe?" push
    const alertPass = await processOverdueSafetyTimers(new Date(expiresAt.getTime() + 1000));
    expect(alertPass.alertedCount).toBe(1);
    expect(alertPass.dispatchedCount).toBe(0);

    const afterAlert = await safetyTimersCollection().findOne({ id: timerId });
    expect(afterAlert?.status).toBe('alerted');
    expect(pushCalls.some((p) => p.title.includes('Are you safe?'))).toBe(true);

    // Step 2: Grace period expires unacknowledged -> emergency dispatch with GPS coordinates
    const dispatchPass = await processOverdueSafetyTimers(new Date(graceExpiresAt.getTime() + 1000));
    expect(dispatchPass.dispatchedCount).toBe(1);
    expect(dispatchPass.dispatchedTimers[0].status).toBe('dispatched');
    expect(dispatchPass.dispatchedTimers[0].dispatch_payload).toContain('28.59310, 77.21970');
    expect(dispatchPass.dispatchedTimers[0].dispatch_payload).toContain('https://maps.google.com/?q=28.5931,77.2197');
  });

  it.each(['missing', 'http', 'network', 'recovery'])('handles %s webhook delivery', async (scenario) => {
    const keys: string[] = [];
    if (scenario === 'missing') delete process.env.SAFETY_DISPATCH_WEBHOOK_URL;
    global.fetch = async (url, init) => {
      if (url !== 'https://alerts.example.test') return new Response();
      keys.push(new Headers(init?.headers).get('Idempotency-Key')!);
      if (scenario === 'network') throw new Error('offline');
      return new Response(null, { status: scenario === 'recovery' && keys.length === 2 ? 202 : 503 });
    };
    const res = await request(app).post('/api/safety/timers')
      .set('Authorization', `Bearer ${userToken}`).send({ duration_minutes: 5 });
    const timer = res.body.timer;
    const deadline = Date.parse(timer.grace_expires_at);
    const first = await processOverdueSafetyTimers(new Date(deadline));
    expect(first.dispatchedCount).toBe(0);
    for (const offset of [1000, 30000, 60000, 90000]) {
      await processOverdueSafetyTimers(new Date(deadline + offset));
    }
    const stored = await safetyTimersCollection().findOne({ id: timer.id });
    const recovered = scenario === 'recovery';
    expect(keys).toEqual(Array(scenario === 'missing' ? 0 : recovered ? 2 : 3).fill(timer.id));
    expect(stored?.dispatch_failed).toBe(!recovered);
    expect(stored?.status).toBe(recovered ? 'dispatched' : 'alerted');
    expect(stored?.dispatched_at !== null).toBe(recovered);
  });

  it('auto-completes an invite-linked safety timer when the rendezvous is marked completed', async () => {
    const inviteRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        receiver_id: partnerId,
        run_mode: 'pace_partner',
        target_date: '2026-12-20',
        target_time: '06:30 AM',
        meeting_spot_name: 'Nehru Park Gate 2',
        meeting_lat: 28.598,
        meeting_lng: 77.198,
        planned_distance_km: 5,
      });
    const inviteId = inviteRes.body.invite.id;

    await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ status: 'accepted' });

    const timerRes = await request(app)
      .post('/api/safety/timers')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ invite_id: inviteId, duration_minutes: 45 });
    expect(timerRes.status).toBe(201);

    const completeRes = await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ status: 'completed' });
    expect(completeRes.status).toBe(200);

    const storedTimer = await safetyTimersCollection().findOne({ id: timerRes.body.timer.id });
    expect(storedTimer?.status).toBe('completed');
  });
});
