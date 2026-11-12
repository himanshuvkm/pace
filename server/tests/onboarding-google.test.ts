import request from 'supertest';
import { OAuth2Client } from 'google-auth-library';
import { createApp } from '../src/app';
import { initDb, closeDb } from '../src/db';

describe('Google Auth & Onboarding', () => {
  let app: any;
  let token: string;

  beforeAll(async () => {
    process.env.DATABASE_DIR = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret';
    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
    await initDb();
    app = createApp();

    const reg = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Runner Two',
        email: 'runner2@example.com',
        password: 'password123'
      });
    token = reg.body.token;
  });

  afterAll(async () => {
    await closeDb();
    jest.restoreAllMocks();
  });

  it('updates runner profile on POST /api/auth/onboarding and sets onboarding_completed to true', async () => {
    const res = await request(app)
      .post('/api/auth/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({
        mode_preference: 'pace_partner',
        pace_min_per_km: 5.15,
        preferred_distance_km: 7.5,
        preferred_time_slot: 'morning',
        running_vibe: ['#Sub20_5K', '#MorningMiles']
      });

    expect(res.status).toBe(200);
    expect(res.body.user.onboarding_completed).toBe(true);
    expect(res.body.user.mode_preference).toBe('pace_partner');
    expect(res.body.user.pace_min_per_km).toBe(5.15);
    expect(res.body.user.preferred_distance_km).toBe(7.5);
    expect(res.body.user.running_vibe).toContain('#Sub20_5K');
  });

  it('rejects POST /api/auth/onboarding when authorization is missing', async () => {
    const res = await request(app)
      .post('/api/auth/onboarding')
      .send({
        mode_preference: 'pace_partner'
      });

    expect(res.status).toBe(401);
  });

  it('rejects /api/auth/google when idToken is missing', async () => {
    const res = await request(app)
      .post('/api/auth/google')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Google ID token is required');
  });

  it('authenticates and creates new user on POST /api/auth/google with valid token', async () => {
    jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockImplementation(async (options: any) => {
      if (options.idToken === 'valid-new-user-token') {
        return {
          getPayload: () => ({
            sub: 'google-sub-12345',
            email: 'newrunner@google.com',
            email_verified: true,
            name: 'New Google Runner',
            picture: 'https://example.com/avatar.png'
          })
        } as any;
      }
      throw new Error('Invalid token');
    });

    const res = await request(app)
      .post('/api/auth/google')
      .send({ idToken: 'valid-new-user-token' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe('newrunner@google.com');
    expect(res.body.user.name).toBe('New Google Runner');
    expect(res.body.user.auth_provider).toBe('google');
    expect(res.body.user.avatar_url).toBe('https://example.com/avatar.png');
    expect(res.body.user.onboarding_completed).toBe(false);
  });

  it('links existing email account on POST /api/auth/google', async () => {
    jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockImplementation(async (options: any) => {
      if (options.idToken === 'valid-existing-user-token') {
        return {
          getPayload: () => ({
            sub: 'google-sub-runner2',
            email: 'runner2@example.com',
            email_verified: true,
            name: 'Runner Two',
            picture: 'https://example.com/runner2.png'
          })
        } as any;
      }
      throw new Error('Invalid token');
    });

    const res = await request(app)
      .post('/api/auth/google')
      .send({ idToken: 'valid-existing-user-token' });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe('runner2@example.com');
  });

  it('rejects POST /api/auth/google when token has no email', async () => {
    jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
      getPayload: () => ({
        sub: 'google-sub-no-email',
        name: 'No Email Runner'
      })
    } as any);

    const res = await request(app)
      .post('/api/auth/google')
      .send({ idToken: 'token-no-email' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Google token must contain a verified email address');
  });

  it('rejects POST /api/auth/google when token is invalid', async () => {
    jest.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockRejectedValue(new Error('Token invalid'));

    const res = await request(app)
      .post('/api/auth/google')
      .send({ idToken: 'invalid-token' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid Google ID token');
  });
});
