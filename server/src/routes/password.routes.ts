import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { getDb, usersCollection } from '../db';
import { validateBody } from '../middleware/validate.middleware';
import { registerSchema } from '../schemas/api.schemas';

export const passwordRouter = Router();
const emailSchema = registerSchema.pick({ email: true });
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

passwordRouter.post('/forgot', validateBody(emailSchema), async (req, res) => {
  const url = process.env.PASSWORD_RESET_WEBHOOK_URL;
  if (!url?.startsWith('https://'))
    return res.status(503).json({ error: 'Email recovery is currently unavailable.' });
  const email = req.body.email.toLowerCase();
  const db = await getDb();
  const tokens = db.collection<{ _id: string; hash: string; expires: Date }>('password_resets');
  await tokens.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  const code = randomBytes(18).toString('base64url');
  const expires = new Date(Date.now() + 900000);
  // Respond identically for unknown, Google-only and local accounts.
  res.status(202).json({ accepted: true });
  try {
    const user = await usersCollection().findOne({ email, auth_provider: 'local' });
    if (!user) return;
    await tokens.updateOne(
      { _id: user.id },
      { $set: { hash: digest(code), expires } },
      { upsert: true },
    );
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code, expires }),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error();
  } catch {
    console.error('Password recovery delivery failed');
  }
});

passwordRouter.post(
  '/reset',
  validateBody(
    emailSchema.extend({
      code: z.string().trim().length(24),
      password: registerSchema.shape.password.refine((p) => p.length >= 8),
    }),
  ),
  async (req, res) => {
    const { email, code, password } = req.body;
    const db = await getDb();
    const user = await usersCollection().findOne({ email: email.toLowerCase(), auth_provider: 'local' });
    const token =
      user &&
      (await db
        .collection<{ _id: string; hash: string; expires: Date }>('password_resets')
        .findOneAndDelete({ _id: user.id, hash: digest(code), expires: { $gt: new Date() } }));
    if (!token) return res.status(400).json({ error: 'Invalid or expired recovery code.' });
    await usersCollection().updateOne(
      { id: token._id },
      { $set: { password_hash: await bcrypt.hash(password, 10), updated_at: new Date() } },
    );
    return res.json({ changed: true });
  },
);
