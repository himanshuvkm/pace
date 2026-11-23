import http from 'http';
import WebSocket from 'ws';
import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb } from '../src/db';
import { setupWebSocketServer } from '../src/ws';

describe('Real-Time WebSocket Server Integration', () => {
  let server: http.Server;
  let port: number;
  let senderToken: string;
  let senderId: string;
  let receiverToken: string;
  let receiverId: string;
  let inviteId: string;

  beforeAll(async () => {
    process.env.DATABASE_DIR = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret-websocket-suite-32-chars';
    await initDb();
    const app = createApp();

    // 1. Create sender and receiver users
    const senderRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Sender WS', email: 'sender-ws@test.com', password: 'password123' });
    senderToken = senderRes.body.token;
    senderId = senderRes.body.user.id;

    const receiverRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Receiver WS', email: 'receiver-ws@test.com', password: 'password123' });
    receiverToken = receiverRes.body.token;
    receiverId = receiverRes.body.user.id;

    // 2. Create and accept an invite
    const inviteRes = await request(app)
      .post('/api/invites')
      .set('Authorization', `Bearer ${senderToken}`)
      .send({
        receiver_id: receiverId,
        run_mode: 'pace_partner',
        target_date: 'Tomorrow',
        target_time: '06:30 AM',
        meeting_spot_name: 'Gate 2, Nehru Park',
        meeting_lat: 28.598,
        meeting_lng: 77.198,
      });
    inviteId = inviteRes.body.invite.id;

    await request(app)
      .patch(`/api/invites/${inviteId}/status`)
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ status: 'accepted' });

    // 3. Start ephemeral HTTP and WS server
    server = http.createServer(app);
    setupWebSocketServer(server);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        port = typeof addr === 'object' && addr ? addr.port : 4001;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDb();
  });

  it('rejects connection without token or inviteId', (done) => {
    const ws = new WebSocket(`ws://localhost:${port}/ws`);
    ws.on('close', (code) => {
      expect(code).toBe(4401);
      done();
    });
  });

  it('rejects connection with invalid token', (done) => {
    const ws = new WebSocket(`ws://localhost:${port}/ws?token=invalid.token.here&inviteId=${inviteId}`);
    ws.on('close', (code) => {
      expect(code).toBe(4401);
      done();
    });
  });

  it('connects successfully and receives messages in real-time', (done) => {
    const senderWs = new WebSocket(`ws://localhost:${port}/ws?token=${senderToken}&inviteId=${inviteId}`);
    const receiverWs = new WebSocket(`ws://localhost:${port}/ws?token=${receiverToken}&inviteId=${inviteId}`);

    let senderConnected = false;
    let receiverConnected = false;

    function checkReady() {
      if (senderConnected && receiverConnected) {
        // Send a message from sender
        senderWs.send(
          JSON.stringify({
            type: 'send_message',
            content: 'Hey Receiver, ready for the morning run!',
            tempId: 'temp-ws-1',
          })
        );
      }
    }

    senderWs.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'connected') {
        senderConnected = true;
        checkReady();
      }
    });

    receiverWs.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'connected') {
        receiverConnected = true;
        checkReady();
      } else if (msg.type === 'new_message') {
        expect(msg.message.content).toBe('Hey Receiver, ready for the morning run!');
        expect(msg.message.sender_id).toBe(senderId);

        senderWs.close();
        receiverWs.close();
        done();
      }
    });
  });

  it('broadcasts typing indicators between participants', (done) => {
    const senderWs = new WebSocket(`ws://localhost:${port}/ws?token=${senderToken}&inviteId=${inviteId}`);
    const receiverWs = new WebSocket(`ws://localhost:${port}/ws?token=${receiverToken}&inviteId=${inviteId}`);

    let receiverReady = false;

    receiverWs.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'connected') {
        receiverReady = true;
      } else if (msg.type === 'user_typing') {
        expect(msg.userId).toBe(senderId);
        expect(msg.isTyping).toBe(true);
        senderWs.close();
        receiverWs.close();
        done();
      }
    });

    senderWs.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'connected') {
        const interval = setInterval(() => {
          if (receiverReady) {
            clearInterval(interval);
            senderWs.send(JSON.stringify({ type: 'typing', isTyping: true }));
          }
        }, 50);
      }
    });
  });

  it('broadcasts live location snippet', (done) => {
    const senderWs = new WebSocket(`ws://localhost:${port}/ws?token=${senderToken}&inviteId=${inviteId}`);
    const receiverWs = new WebSocket(`ws://localhost:${port}/ws?token=${receiverToken}&inviteId=${inviteId}`);

    let receiverReady = false;

    receiverWs.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'connected') {
        receiverReady = true;
      } else if (msg.type === 'new_message' && msg.message.content.includes('Live GPS Location')) {
        expect(msg.message.content).toContain('28.598');
        senderWs.close();
        receiverWs.close();
        done();
      }
    });

    senderWs.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'connected') {
        const interval = setInterval(() => {
          if (receiverReady) {
            clearInterval(interval);
            senderWs.send(JSON.stringify({ type: 'share_location', lat: 28.598, lng: 77.198 }));
          }
        }, 50);
      }
    });
  });
});
