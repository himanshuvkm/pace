import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb } from '../src/db';

describe('Rendezvous Invites Endpoints', () => {
  let app: any;
  let senderToken: string;
  let senderId: string;
  let receiverToken: string;
  let receiverId: string;
  let thirdPartyToken: string;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret';
    await initDb();
    app = createApp();

    const senderRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Sender Runner', email: 'sender@test.com', password: 'password123' });
    senderToken = senderRes.body.token;
    senderId = senderRes.body.user.id;

    const receiverRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Receiver Runner', email: 'receiver@test.com', password: 'password123' });
    receiverToken = receiverRes.body.token;
    receiverId = receiverRes.body.user.id;

    const thirdRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Third Runner', email: 'third@test.com', password: 'password123' });
    thirdPartyToken = thirdRes.body.token;
  });

  afterAll(async () => {
    await closeDb();
  });

  let inviteId: string;

  it('creates a 5-point rendezvous invite', async () => {
    const res = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${senderToken}`)
      .send({
        receiver_id: receiverId,
        run_mode: 'pace_partner',
        target_date: 'Tomorrow Morning',
        target_time: '06:30 AM',
        meeting_spot_name: 'Gate 2, Nehru Park',
        meeting_lat: 28.598,
        meeting_lng: 77.198,
        planned_distance_km: 6.5,
        message: 'See you at the gate',
        post_run_plan: 'Artisan espresso at Blue Tokai',
      });

    expect(res.status).toBe(201);
    expect(res.body.invite.message).toBe('See you at the gate');
    expect(res.body.invite.sender_id).toBe(senderId);
    expect(res.body.invite.receiver_id).toBe(receiverId);
    expect(res.body.invite.status).toBe('pending');
    expect(res.body.invite.meeting_spot_name).toBe('Gate 2, Nehru Park');
    expect(res.body.invite.post_run_plan).toBe('Artisan espresso at Blue Tokai');
    inviteId = res.body.invite.id;
  });

  it('rejects sending invite to oneself', async () => {
    const res = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${senderToken}`)
      .send({
        receiver_id: senderId,
        target_date: 'Today',
        target_time: '07:00 AM',
        meeting_spot_name: 'Park',
        meeting_lat: 28.5,
        meeting_lng: 77.2,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('yourself');
  });

  it('lists incoming and outgoing invites for users', async () => {
    // Receiver incoming
    const inRes = await request(app)
      .get('/api/invites?filter=incoming')
      .set('Authorization', `Bearer ${receiverToken}`);
    expect(inRes.status).toBe(200);
    expect(inRes.body.invites.length).toBe(1);
    expect(inRes.body.invites[0].id).toBe(inviteId);
    expect(inRes.body.invites[0].sender.name).toBe('Sender Runner');

    // Sender outgoing
    const outRes = await request(app)
      .get('/api/invites?filter=outgoing')
      .set('Authorization', `Bearer ${senderToken}`);
    expect(outRes.status).toBe(200);
    expect(outRes.body.invites.length).toBe(1);
    expect(outRes.body.invites[0].receiver.name).toBe('Receiver Runner');
  });

  it('prevents unauthorized third party from accepting or declining', async () => {
    const res = await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${thirdPartyToken}`)
      .send({ status: 'accepted' });

    expect(res.status).toBe(403);
  });

  it('prevents sender from accepting their own invite', async () => {
    const res = await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ status: 'accepted' });

    expect(res.status).toBe(403);
  });

  it('allows recipient to accept the invite', async () => {
    const res = await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ status: 'accepted' });

    expect(res.status).toBe(200);
    expect(res.body.invite.status).toBe('accepted');
  });

  it('allows registering a push notification token', async () => {
    const res = await request(app)
      .post('/api/users/push-token')
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ push_token: 'ExponentPushToken[mock-receiver-push-token]' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.push_token).toBe('ExponentPushToken[mock-receiver-push-token]');
  });

  it('allows participant to check in arrival at the meeting spot', async () => {
    const res = await request(app)
      .post(`/api/invites/${inviteId}/arrive`)
      .set('Authorization', `Bearer ${receiverToken}`);

    expect(res.status).toBe(200);
    expect(res.body.invite.status).toBe('arrived_at_spot');
    expect(res.body.invite.receiver_arrived).toBe(true);
  });

  it('allows sender to check in arrival as well', async () => {
    const res = await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ status: 'arrived_at_spot' });

    expect(res.status).toBe(200);
    expect(res.body.invite.status).toBe('arrived_at_spot');
    expect(res.body.invite.sender_arrived).toBe(true);
  });

  it('allows participant to mark an arrived rendezvous as completed', async () => {
    const res = await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ status: 'completed' });

    expect(res.status).toBe(200);
    expect(res.body.invite.status).toBe('completed');
  });
});
