import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb } from '../src/db';

describe('Auth Endpoints', () => {
  let app: any;

  beforeAll(async () => {
    process.env.MONGODB_URI = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret';
    await initDb();
    app = createApp();
  });

  afterAll(async () => {
    await closeDb();
  });

  it('registers a new user and returns JWT token and profile', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Runner One',
        email: 'runner1@example.com',
        password: 'password123'
      });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe('runner1@example.com');
    expect(res.body.user.name).toBe('Runner One');
    expect(res.body.user.onboarding_completed).toBe(false);
    expect(res.body.user.password_hash).toBeUndefined();
  });

  it('rejects registration with duplicate email', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Duplicate',
        email: 'runner1@example.com',
        password: 'password123'
      });

    expect(res.status).toBe(409);
    expect(res.body.error).toContain('already exists');
  });

  it('rejects registration with missing fields or short password', async () => {
    const missingRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Short',
        email: 'short@example.com'
      });
    expect(missingRes.status).toBe(400);

    const shortPwRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Short',
        email: 'short@example.com',
        password: '123'
      });
    expect(shortPwRes.status).toBe(400);
    expect(shortPwRes.body.error).toContain('6 characters');
  });

  it('authenticates user on login with valid credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'runner1@example.com',
        password: 'password123'
      });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe('runner1@example.com');
  });

  it('rejects login with invalid password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'runner1@example.com',
        password: 'wrongpassword'
      });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('rejects login with non-existent email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'nonexistent@example.com',
        password: 'password123'
      });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('rejects login with missing fields', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'runner1@example.com'
      });

    expect(res.status).toBe(400);
  });

  it('fetches current user profile via GET /api/auth/me', async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'runner1@example.com',
        password: 'password123'
      });

    const token = loginRes.body.token;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('runner1@example.com');
  });

  it('rejects GET /api/auth/me without authorization header or invalid token', async () => {
    const noHeaderRes = await request(app).get('/api/auth/me');
    expect(noHeaderRes.status).toBe(401);

    const badTokenRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid-token-value');
    expect(badTokenRes.status).toBe(401);
  });

  it('responds on /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

 it('accepts a delivered recovery code only once',async()=>{
  const email='recovery@example.com';
  await request(app).post('/api/auth/register').send({email,password:'first-password',name:'Recovery Test'}).expect(201);
  const originalFetch=global.fetch;
  const oldUrl=process.env.PASSWORD_RESET_WEBHOOK_URL;
  let deliver!:(value:string)=>void;
  const delivered=new Promise<string>(resolve=>{deliver=resolve});
  process.env.PASSWORD_RESET_WEBHOOK_URL='https://example.invalid/reset';
  global.fetch=async(_,options)=>{deliver(JSON.parse(String(options?.body)).code);return new Response('ok')};
  try{
    await request(app).post('/api/auth/forgot').send({email}).expect(202);
    const code=await delivered;
    const password='second-password';
    await request(app).post('/api/auth/reset').send({email,password,code}).expect(200);
    await request(app).post('/api/auth/reset').send({email,password,code}).expect(400);
    await request(app).post('/api/auth/login').send({email,password}).expect(200);
  }finally{
    global.fetch=originalFetch;
    if(oldUrl)process.env.PASSWORD_RESET_WEBHOOK_URL=oldUrl;
    else delete process.env.PASSWORD_RESET_WEBHOOK_URL;
  }
 });
});
