import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb, usersCollection } from '../src/db';
import { seedCafePartners } from '../src/db/seeds';

describe('Post-Run Reviews, Reputation & Cafe Perks Endpoints', () => {
  let app: any;
  let senderToken: string;
  let senderId: string;
  let receiverToken: string;
  let receiverId: string;
  let thirdToken: string;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret-key-at-least-32-chars';
    await initDb();
    await seedCafePartners();
    app = createApp();

    const senderRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Aarav Pacer', email: 'aarav.postrun@test.com', password: 'password123' });
    senderToken = senderRes.body.token;
    senderId = senderRes.body.user.id;

    const receiverRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Riya Runner', email: 'riya.postrun@test.com', password: 'password123' });
    receiverToken = receiverRes.body.token;
    receiverId = receiverRes.body.user.id;

    const thirdRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Stranger Runner', email: 'stranger.postrun@test.com', password: 'password123' });
    thirdToken = thirdRes.body.token;
  });

  afterAll(async () => {
    await closeDb();
  });

  it('completes a run near a partner cafe, updates streaks, and issues QR vouchers to both runners', async () => {
    const createRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${senderToken}`)
      .send({
        receiver_id: receiverId,
        run_mode: 'running_date',
        target_date: 'This Saturday',
        target_time: '06:30 AM',
        meeting_spot_name: 'Gate 2, Nehru Park',
        meeting_lat: 28.598,
        meeting_lng: 77.198,
        planned_distance_km: 5.0,
        post_run_plan: 'Artisan espresso at Blue Tokai',
      });
    expect(createRes.status).toBe(201);
    const inviteId = createRes.body.invite.id;

    await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ status: 'accepted' });

    const completeRes = await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ status: 'completed' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.invite.status).toBe('completed');

    // Both participants should have incremented streak_count and total_runs_completed
    const senderDoc = await usersCollection().findOne({ id: senderId });
    const receiverDoc = await usersCollection().findOne({ id: receiverId });
    expect(senderDoc?.streak_count).toBe(2);
    expect(senderDoc?.total_runs_completed).toBe(1);
    expect(receiverDoc?.streak_count).toBe(2);
    expect(receiverDoc?.total_runs_completed).toBe(1);

    // Both participants should have received a 15% cafe voucher near Nehru Park
    const senderVouchers = await request(app)
      .get('/api/runs/vouchers')
      .set('Authorization', `Bearer ${senderToken}`);
    expect(senderVouchers.status).toBe(200);
    expect(senderVouchers.body.vouchers.length).toBe(1);
    expect(senderVouchers.body.vouchers[0].cafe_name).toContain('Blue Tokai');
    expect(senderVouchers.body.vouchers[0].discount_pct).toBe(15);
    expect(senderVouchers.body.vouchers[0].distance_to_spot_km).toBeLessThanOrEqual(2);

    const receiverVouchers = await request(app)
      .get('/api/runs/vouchers')
      .set('Authorization', `Bearer ${receiverToken}`);
    expect(receiverVouchers.status).toBe(200);
    expect(receiverVouchers.body.vouchers.length).toBe(1);
    expect(receiverVouchers.body.vouchers[0].code).not.toBe(senderVouchers.body.vouchers[0].code);

    // Submit review from sender -> receiver
    const reviewRes = await request(app)
      .post(`/api/runs/${inviteId}/review`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({
        pace_accuracy: 'spot_on',
        endorsements: ['#Punctual', '#GreatPacer', '#InvalidTag'],
        notes: 'Held exact 5:20/km splits all the way!',
      });
    expect(reviewRes.status).toBe(201);
    expect(reviewRes.body.review.pace_accuracy).toBe('spot_on');
    expect(reviewRes.body.review.endorsements).toEqual(['#Punctual', '#GreatPacer']);
    expect(reviewRes.body.reputation_awarded).toBe(25); // 15 + 2*5
    expect(reviewRes.body.partner.reputation_score).toBe(125);
    expect(reviewRes.body.partner.endorsement_counts).toEqual({
      Punctual: 1,
      GreatPacer: 1,
    });

    // Reject duplicate review from same participant
    const dupRes = await request(app)
      .post(`/api/runs/${inviteId}/review`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ pace_accuracy: 'faster', endorsements: [] });
    expect(dupRes.status).toBe(409);

    // Reject third party access to summary or review
    const summaryForbidden = await request(app)
      .get(`/api/runs/${inviteId}/summary`)
      .set('Authorization', `Bearer ${thirdToken}`);
    expect(summaryForbidden.status).toBe(403);

    // Fetch run summary for receiver (who hasn't reviewed yet)
    const summaryRes = await request(app)
      .get(`/api/runs/${inviteId}/summary`)
      .set('Authorization', `Bearer ${receiverToken}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.my_review).toBeNull();
    expect(summaryRes.body.partner_review.pace_accuracy).toBe('spot_on');
    expect(summaryRes.body.voucher.code).toBe(receiverVouchers.body.vouchers[0].code);

    // Redeem voucher
    const voucherCode = senderVouchers.body.vouchers[0].code;
    const forbiddenRedeem = await request(app)
      .post(`/api/runs/vouchers/${voucherCode}/redeem`)
      .set('Authorization', `Bearer ${receiverToken}`);
    expect(forbiddenRedeem.status).toBe(403);

    const redeemRes = await request(app)
      .post(`/api/runs/vouchers/${voucherCode}/redeem`)
      .set('Authorization', `Bearer ${senderToken}`);
    expect(redeemRes.status).toBe(200);
    expect(redeemRes.body.voucher.redeemed).toBe(true);
    expect(redeemRes.body.voucher.redeemed_at).toBeTruthy();
  });

  it('auto-completes an accepted invite when review is submitted directly and omits voucher when no cafe within 2km', async () => {
    const createRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${senderToken}`)
      .send({
        receiver_id: receiverId,
        run_mode: 'pace_partner',
        target_date: 'Tomorrow Morning',
        target_time: '06:00 AM',
        meeting_spot_name: 'Remote Highway Track',
        meeting_lat: 28.950,
        meeting_lng: 77.600,
        planned_distance_km: 8.0,
      });
    const inviteId = createRes.body.invite.id;

    await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ status: 'accepted' });

    const reviewRes = await request(app)
      .post(`/api/runs/${inviteId}/review`)
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({
        pace_accuracy: 'faster',
        endorsements: ['#NegativeSplitter'],
      });

    expect(reviewRes.status).toBe(201);
    expect(reviewRes.body.voucher).toBeNull();
    expect(reviewRes.body.reputation_awarded).toBe(13); // 8 + 5

    const summaryRes = await request(app)
      .get(`/api/runs/${inviteId}/summary`)
      .set('Authorization', `Bearer ${senderToken}`);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.invite.status).toBe('completed');
    expect(summaryRes.body.nearby_cafe).toBeNull();
  });

  it('lists nearby partner cafes filtered by coordinates and radius', async () => {
    const res = await request(app)
      .get('/api/runs/cafes?lat=28.598&lng=77.198&radius=2')
      .set('Authorization', `Bearer ${senderToken}`);
    expect(res.status).toBe(200);
    expect(res.body.cafes.length).toBeGreaterThanOrEqual(1);
    expect(res.body.cafes[0].brand).toBe('Blue Tokai');
  });
});
