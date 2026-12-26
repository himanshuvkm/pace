import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb } from '../src/db';

describe('Profile Avatar Upload & Thumbnail Generation', () => {
  let app: any;
  let userToken: string;
  let tempUploadDir: string;

  beforeAll(async () => {
    tempUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pace-avatars-'));
    process.env.UPLOAD_DIR = tempUploadDir;
    process.env.MONGODB_URI = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret-long-enough-for-security';
    await initDb();
    app = createApp();

    const regRes = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Photo Runner', email: 'avatar@test.com', password: 'password123' });
    userToken = regRes.body.token;
  });

  afterAll(async () => {
    await closeDb();
    await fs.rm(tempUploadDir, { recursive: true, force: true });
    delete process.env.UPLOAD_DIR;
  });

  it('uploads a multipart avatar image, generates a 128x128 thumbnail, and serves both statically', async () => {
    const pngBuffer = await sharp({
      create: {
        width: 600,
        height: 400,
        channels: 3,
        background: { r: 16, g: 185, b: 129 },
      },
    })
      .png()
      .toBuffer();

    const res = await request(app)
      .post('/api/users/avatar')
      .set('Authorization', `Bearer ${userToken}`)
      .attach('avatar', pngBuffer, 'runner.png');

    expect(res.status).toBe(200);
    expect(res.body.avatar_url).toMatch(/^\/uploads\/avatars\/.+\.jpg$/);
    expect(res.body.avatar_thumbnail_url).toMatch(/^\/uploads\/avatars\/.+-thumb\.jpg$/);
    expect(res.body.user.avatar_url).toBe(res.body.avatar_url);
    expect(res.body.user.avatar_thumbnail_url).toBe(res.body.avatar_thumbnail_url);

    // Verify thumbnail dimensions on disk
    const thumbFile = path.join(tempUploadDir, res.body.avatar_thumbnail_url.replace('/uploads/', ''));
    const thumbMeta = await sharp(thumbFile).metadata();
    expect(thumbMeta.width).toBe(128);
    expect(thumbMeta.height).toBe(128);

    // Verify static serving
    const fetchThumb = await request(app).get(res.body.avatar_thumbnail_url);
    expect(fetchThumb.status).toBe(200);
    expect(fetchThumb.headers['content-type']).toMatch(/image\/jpeg/);
  });

  it('accepts a valid camera upload above the default JSON limit only on the avatar route', async () => {
    const photo = await sharp({
      create: { width: 720, height: 720, channels: 3, background: '#A6331B' },
    }).png({ compressionLevel: 0 }).toBuffer();
    const payload = { image_base64: photo.toString('base64') };
    expect(payload.image_base64.length).toBeGreaterThan(1024 * 1024);
    await request(app).patch('/api/users/profile')
      .set('Authorization', `Bearer ${userToken}`).send(payload).expect(413);
    await request(app).post('/api/users/avatar')
      .set('Authorization', `Bearer ${userToken}`).send(payload).expect(200);
  });

  it('supports base64 image upload and deletion', async () => {
    const jpegBuffer = await sharp({
      create: {
        width: 240,
        height: 240,
        channels: 3,
        background: { r: 244, g: 63, b: 94 },
      },
    })
      .jpeg()
      .toBuffer();

    const base64Payload = `data:image/jpeg;base64,${jpegBuffer.toString('base64')}`;
    const res = await request(app)
      .post('/api/users/avatar')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ image_base64: base64Payload });

    expect(res.status).toBe(200);
    expect(res.body.avatar_url).toMatch(/^\/uploads\/avatars\/.+\.jpg$/);

    const delRes = await request(app)
      .delete('/api/users/avatar')
      .set('Authorization', `Bearer ${userToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.user.avatar_url).toBeNull();
    expect(delRes.body.user.avatar_thumbnail_url).toBeNull();
  });

  it('rejects non-image payloads and oversized files (> 5 MB)', async () => {
    const invalidRes = await request(app)
      .post('/api/users/avatar')
      .set('Authorization', `Bearer ${userToken}`)
      .attach('avatar', Buffer.from('not-an-image-file'), 'fake.png');
    expect(invalidRes.status).toBe(400);

    const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 512, 0xff);
    const largeRes = await request(app)
      .post('/api/users/avatar')
      .set('Authorization', `Bearer ${userToken}`)
      .attach('avatar', oversizedBuffer, 'huge.jpg');
    expect(largeRes.status).toBe(413);
  });
});
