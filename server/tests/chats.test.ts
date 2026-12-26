import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb } from '../src/db';

describe('1-on-1 Rendezvous Chat Endpoints', () => {
  let app: any;
  let receiverId: string;
  let senderToken: string;
  let receiverToken: string;
  let thirdPartyToken: string;
  let pendingInviteId: string;
  let acceptedInviteId: string;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret';
    await initDb();
    app = createApp();

    const s = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Chat Sender', email: 'csender@test.com', password: 'password123' });
    senderToken = s.body.token;

    const r = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Chat Receiver', email: 'creceiver@test.com', password: 'password123' });
    receiverId=r.body.user.id;
    receiverToken = r.body.token;

    const t = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Chat Bystander', email: 'cbystander@test.com', password: 'password123' });
    thirdPartyToken = t.body.token;

    // Create pending invite
    const pInv = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${senderToken}`)
      .send({
        receiver_id: r.body.user.id,
        target_date: 'Tomorrow',
        target_time: '06:00 AM',
        meeting_spot_name: 'Lodhi Garden',
        meeting_lat: 28.59,
        meeting_lng: 77.21,
      });
    pendingInviteId = pInv.body.invite.id;

    // Create accepted invite
    const aInv = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${senderToken}`)
      .send({
        receiver_id: r.body.user.id,
        target_date: 'Saturday',
        target_time: '07:00 AM',
        meeting_spot_name: 'Nehru Park',
        meeting_lat: 28.60,
        meeting_lng: 77.20,
      });
    acceptedInviteId = aInv.body.invite.id;
    await request(app)
      .patch(`/api/invites/${acceptedInviteId}/status`)
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ status: 'accepted' });
  });

  afterAll(async () => {
    await closeDb();
  });

  it('rejects sending chat messages for pending unaccepted invites', async () => {
    const res = await request(app)
      .post(`/api/chats/${pendingInviteId}`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ content: 'Hey, are you free?' });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('accepted');
  });

  it('rejects chat access from non-participating third parties', async () => {
    const res = await request(app)
      .get(`/api/chats/${acceptedInviteId}`)
      .set('Authorization', `Bearer ${thirdPartyToken}`);

    expect(res.status).toBe(403);
  });

  it('allows participants to exchange messages on accepted invite', async () => {
    // Sender posts message
    const sendRes = await request(app)
      .post(`/api/chats/${acceptedInviteId}`)
      .set('Authorization', `Bearer ${senderToken}`)
      .send({ content: "I'll be at Gate 2 wearing navy blue shorts." });

    expect(sendRes.status).toBe(201);
    expect(sendRes.body.message.content).toBe("I'll be at Gate 2 wearing navy blue shorts.");
    expect(sendRes.body.message.sender_name).toBe('Chat Sender');

    // Receiver posts reply
    const replyRes = await request(app)
      .post(`/api/chats/${acceptedInviteId}`)
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ content: 'Perfect! See you there at 07:00 AM.' });

    expect(replyRes.status).toBe(201);

    // Receiver fetches message history
    const listRes = await request(app)
      .get(`/api/chats/${acceptedInviteId}`)
      .set('Authorization', `Bearer ${receiverToken}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.messages.length).toBe(2);
    expect(listRes.body.messages[0].content).toBe("I'll be at Gate 2 wearing navy blue shorts.");
    expect(listRes.body.messages[1].content).toBe('Perfect! See you there at 07:00 AM.');
  });

  it('blocks new messages in both directions and hides the plan',async()=>{
    await request(app).post('/api/safety/block').set('Authorization','Bearer '+senderToken).send({target:receiverId,report:'Unwanted contact'}).expect(200);
    for(const token of [senderToken,receiverToken]){
      await request(app).post('/api/chats/'+acceptedInviteId).set('Authorization','Bearer '+token).send({content:'Hello'}).expect(403);
      const list=await request(app).get('/api/invites').set('Authorization','Bearer '+token).expect(200);
      expect(list.body.invites).toHaveLength(0);
    }
  });
});
