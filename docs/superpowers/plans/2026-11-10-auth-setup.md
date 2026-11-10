# Authentication Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement full-stack authentication for RunMate with manual email/password login/signup, Google OAuth2 Single Sign-On, post-signup athletic onboarding, and secure JWT session persistence.

**Architecture:** Node.js/Express backend with an in-process `@electric-sql/pglite` database (PostgreSQL-compatible) issuing HS256 JWTs and validating Google ID tokens; Expo SDK 58 client with `AuthContext`, `expo-secure-store`, `expo-auth-session`, and `expo-router` v4 navigation guards.

**Tech Stack:**
- Backend: Express.js, `@electric-sql/pglite`, `bcryptjs`, `jsonwebtoken`, `google-auth-library`, `tsx`, `jest`, `supertest`.
- Client: Expo SDK 58, React Native 0.88, Expo Router v4, `expo-secure-store`, `expo-auth-session`, `expo-crypto`, `expo-web-browser`.

**Spec:** [docs/superpowers/specs/2026-11-10-auth-setup-design.md](file:///home/himanshu/Documents/Projects/pace/docs/superpowers/specs/2026-11-10-auth-setup-design.md)

## Global Constraints
- Expo SDK 58 compatibility: Always install Expo packages via `npx expo install <package>`.
- Client route structure: Expo Router routes must live strictly inside `src/app/`, non-route files outside `src/app/`.
- Cross-platform network resolution: Client API requests must resolve dynamic host IP (`Constants.expoConfig?.hostUri`) rather than hardcoded `localhost`.
- Password security: Never store plain text passwords; hash with `bcryptjs` (salt rounds 10) and omit password hashes in API responses.

---

### Task 1: Setup Backend Scaffolding, Database Adapter & User Schema

**Files:**
- Create: `server/package.json`
- Create: `server/tsconfig.json`
- Create: `server/src/db/index.ts`
- Create: `server/src/db/schema.sql`
- Create: `server/tests/db.test.ts`

**Interfaces:**
- Produces: `query(sql: string, params?: any[]): Promise<any>`
- Produces: `initDb(): Promise<void>`
- Produces: `closeDb(): Promise<void>`

- [ ] **Step 1: Write failing database initialization test**

```typescript
// server/tests/db.test.ts
import { initDb, query, closeDb } from '../src/db';

describe('Database Adapter', () => {
  afterAll(async () => {
    await closeDb();
  });

  it('initializes schema and connects to PGlite', async () => {
    await initDb();
    const res = await query('SELECT 1 as val');
    expect(res.rows[0].val).toBe(1);

    const tables = await query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users'"
    );
    expect(tables.rows.length).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npm test tests/db.test.ts`
Expected: FAIL (module not found or dependencies not installed)

- [ ] **Step 3: Setup server configuration and implement DB adapter**

Create `server/package.json`:
```json
{
  "name": "pace-server",
  "version": "1.0.0",
  "main": "src/index.ts",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "test": "jest --runInBand --detectOpenHandles"
  },
  "dependencies": {
    "@electric-sql/pglite": "^0.2.14",
    "bcryptjs": "^3.0.2",
    "cors": "^2.8.5",
    "dotenv": "^16.4.7",
    "express": "^4.21.2",
    "google-auth-library": "^9.15.1",
    "jsonwebtoken": "^9.0.2"
  },
  "devDependencies": {
    "@types/bcryptjs": "^2.4.6",
    "@types/cors": "^2.8.17",
    "@types/express": "^5.0.0",
    "@types/jest": "^29.5.14",
    "@types/jsonwebtoken": "^9.0.8",
    "@types/node": "^22.13.4",
    "@types/supertest": "^6.0.2",
    "jest": "^29.7.0",
    "supertest": "^7.0.0",
    "ts-jest": "^29.2.5",
    "tsx": "^4.19.3",
    "typescript": "^5.7.3"
  }
}
```

Create `server/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "esModuleInterop": true,
    "strict": true,
    "skipLibCheck": true,
    "outDir": "dist"
  },
  "include": ["src/**/*"]
}
```

Create `server/jest.config.js`:
```javascript
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.ts']
};
```

Create `server/src/db/schema.sql`:
```sql
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  name TEXT NOT NULL,
  avatar_url TEXT,
  auth_provider TEXT NOT NULL DEFAULT 'local',
  google_id TEXT UNIQUE,
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  bio TEXT DEFAULT '',
  gender TEXT DEFAULT '',
  mode_preference TEXT NOT NULL DEFAULT 'both',
  pace_min_per_km NUMERIC NOT NULL DEFAULT 5.30,
  preferred_distance_km NUMERIC NOT NULL DEFAULT 5.0,
  preferred_time_slot TEXT NOT NULL DEFAULT 'morning',
  running_vibe TEXT[] NOT NULL DEFAULT '{}',
  streak_count INT NOT NULL DEFAULT 1,
  last_lat DOUBLE PRECISION NOT NULL DEFAULT 28.6139,
  last_lng DOUBLE PRECISION NOT NULL DEFAULT 77.2090,
  emergency_contact TEXT DEFAULT '',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

Create `server/src/db/index.ts`:
```typescript
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path';

let db: PGlite | null = null;

export async function getDb(): Promise<PGlite> {
  if (!db) {
    const dataDir = process.env.DATABASE_DIR || path.join(__dirname, '../../.pglite-data');
    db = new PGlite(dataDir);
  }
  return db;
}

export async function query(sql: string, params: any[] = []): Promise<any> {
  const client = await getDb();
  return client.query(sql, params);
}

export async function initDb(): Promise<void> {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const client = await getDb();
  await client.exec(schemaSql);
}

export async function closeDb(): Promise<void> {
  if (db) {
    await db.close();
    db = null;
  }
}
```

- [ ] **Step 4: Install server dependencies and run test**

Run: `cd server && npm install && npm test tests/db.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/
git commit -m "feat(backend): initialize backend server with PGlite database adapter and user schema"
```

---

### Task 2: Backend Auth Service, JWT Middleware & Manual Auth Endpoints

**Files:**
- Create: `server/src/services/auth.service.ts`
- Create: `server/src/middleware/auth.middleware.ts`
- Create: `server/src/routes/auth.routes.ts`
- Create: `server/src/app.ts`
- Create: `server/tests/auth.test.ts`

**Interfaces:**
- Produces: `POST /api/auth/register` (body: `{ name, email, password }`)
- Produces: `POST /api/auth/login` (body: `{ email, password }`)
- Produces: `GET /api/auth/me` (header: `Authorization: Bearer <token>`)
- Produces: `requireAuth` Express middleware

- [ ] **Step 1: Write failing tests for register, login, and me endpoints**

```typescript
// server/tests/auth.test.ts
import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb, query } from '../src/db';

describe('Auth Endpoints', () => {
  let app: any;

  beforeAll(async () => {
    process.env.DATABASE_DIR = 'memory://';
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npm test tests/auth.test.ts`
Expected: FAIL (cannot find `../src/app`)

- [ ] **Step 3: Implement AuthService, AuthMiddleware, and AuthRoutes**

Create `server/src/services/auth.service.ts`:
```typescript
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db';

const JWT_SECRET = process.env.JWT_SECRET || 'runmate-development-secret-key-32chars';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  auth_provider: string;
  onboarding_completed: boolean;
  mode_preference: string;
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: string;
  running_vibe: string[];
  streak_count: number;
  last_lat: number;
  last_lng: number;
  emergency_contact: string;
}

export function sanitizeUser(raw: any): UserProfile {
  const { password_hash, ...sanitized } = raw;
  return {
    ...sanitized,
    pace_min_per_km: Number(sanitized.pace_min_per_km),
    preferred_distance_km: Number(sanitized.preferred_distance_km),
    last_lat: Number(sanitized.last_lat),
    last_lng: Number(sanitized.last_lng)
  };
}

export function generateToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '30d' });
}

export function verifyToken(token: string): { userId: string } {
  return jwt.verify(token, JWT_SECRET) as { userId: string };
}

export async function registerUser(name: string, email: string, password: string) {
  const cleanEmail = email.trim().toLowerCase();
  const existing = await query('SELECT id FROM users WHERE email = $1', [cleanEmail]);
  if (existing.rows.length > 0) {
    const error: any = new Error('An account with this email already exists');
    error.statusCode = 409;
    throw error;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

  const insertResult = await query(
    `INSERT INTO users (id, name, email, password_hash, auth_provider)
     VALUES ($1, $2, $3, $4, 'local')
     RETURNING *`,
    [id, name.trim(), cleanEmail, passwordHash]
  );

  const user = sanitizeUser(insertResult.rows[0]);
  const token = generateToken(user.id);
  return { user, token };
}

export async function loginUser(email: string, password: string) {
  const cleanEmail = email.trim().toLowerCase();
  const result = await query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
  if (result.rows.length === 0) {
    const error: any = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  const userRecord = result.rows[0];
  if (!userRecord.password_hash) {
    const error: any = new Error('This account was created with Google Sign-In. Please sign in with Google.');
    error.statusCode = 400;
    throw error;
  }

  const match = await bcrypt.compare(password, userRecord.password_hash);
  if (!match) {
    const error: any = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  const user = sanitizeUser(userRecord);
  const token = generateToken(user.id);
  return { user, token };
}

export async function getUserById(userId: string) {
  const result = await query('SELECT * FROM users WHERE id = $1', [userId]);
  if (result.rows.length === 0) {
    const error: any = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return sanitizeUser(result.rows[0]);
}
```

Create `server/src/middleware/auth.middleware.ts`:
```typescript
import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../services/auth.service';

export interface AuthenticatedRequest extends Request {
  userId?: string;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication token required' });
    return;
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = verifyToken(token);
    req.userId = decoded.userId;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}
```

Create `server/src/routes/auth.routes.ts`:
```typescript
import { Router, Request, Response } from 'express';
import { registerUser, loginUser, getUserById } from '../services/auth.service';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth.middleware';

export const authRouter = Router();

authRouter.post('/register', async (req: Request, res: Response): Promise<void> => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    res.status(400).json({ error: 'Name, email, and password are required' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters' });
    return;
  }

  try {
    const result = await registerUser(name, email, password);
    res.status(201).json(result);
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Internal server error' });
  }
});

authRouter.post('/login', async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  try {
    const result = await loginUser(email, password);
    res.status(200).json(result);
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Internal server error' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await getUserById(req.userId!);
    res.status(200).json({ user });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Internal server error' });
  }
});
```

Create `server/src/app.ts`:
```typescript
import express from 'express';
import cors from 'cors';
import { authRouter } from './routes/auth.routes';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'runmate-api' });
  });

  app.use('/api/auth', authRouter);

  return app;
}
```

Create `server/src/index.ts`:
```typescript
import dotenv from 'dotenv';
dotenv.config();

import { createApp } from './app';
import { initDb } from './db';

const PORT = Number(process.env.PORT) || 4000;

async function start() {
  await initDb();
  const app = createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[RunMate Server] Listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('[RunMate Server] Fatal startup error:', err);
  process.exit(1);
});
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd server && npm test tests/auth.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/
git commit -m "feat(backend): implement register, login, and me auth endpoints with JWT"
```

---

### Task 3: Backend Google Auth Verification & Onboarding Endpoint

**Files:**
- Modify: `server/src/services/auth.service.ts`
- Modify: `server/src/routes/auth.routes.ts`
- Create: `server/tests/onboarding-google.test.ts`

**Interfaces:**
- Produces: `POST /api/auth/google` (body: `{ idToken }`)
- Produces: `POST /api/auth/onboarding` (body: `{ mode_preference, pace_min_per_km, preferred_distance_km, preferred_time_slot, running_vibe? }`)

- [ ] **Step 1: Write failing tests for onboarding and google auth mock**

```typescript
// server/tests/onboarding-google.test.ts
import request from 'supertest';
import { createApp } from '../src/app';
import { initDb, closeDb } from '../src/db';

describe('Google Auth & Onboarding', () => {
  let app: any;
  let token: string;

  beforeAll(async () => {
    process.env.DATABASE_DIR = 'memory://';
    process.env.JWT_SECRET = 'test-jwt-secret';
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

  it('rejects /api/auth/google when idToken is missing', async () => {
    const res = await request(app)
      .post('/api/auth/google')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Google ID token is required');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npm test tests/onboarding-google.test.ts`
Expected: FAIL (404 on onboarding or missing handler)

- [ ] **Step 3: Implement Google verification and Onboarding service & routes**

In `server/src/services/auth.service.ts`, add:
```typescript
import { OAuth2Client } from 'google-auth-library';

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

export async function loginWithGoogleIdToken(idToken: string) {
  let payload: any;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID
    });
    payload = ticket.getPayload();
  } catch (err: any) {
    const error: any = new Error('Invalid Google ID token');
    error.statusCode = 401;
    throw error;
  }

  if (!payload || !payload.email) {
    const error: any = new Error('Google token did not contain email');
    error.statusCode = 400;
    throw error;
  }

  const googleId = payload.sub;
  const email = payload.email.toLowerCase();
  const name = payload.name || payload.given_name || 'Runner';
  const avatarUrl = payload.picture || null;

  // Check if user exists by google_id or email
  let result = await query(
    'SELECT * FROM users WHERE google_id = $1 OR email = $2',
    [googleId, email]
  );

  let userRecord;
  if (result.rows.length === 0) {
    const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const insertRes = await query(
      `INSERT INTO users (id, name, email, avatar_url, auth_provider, google_id)
       VALUES ($1, $2, $3, $4, 'google', $5)
       RETURNING *`,
      [id, name, email, avatarUrl, googleId]
    );
    userRecord = insertRes.rows[0];
  } else {
    userRecord = result.rows[0];
    if (!userRecord.google_id) {
      await query(
        'UPDATE users SET google_id = $1, avatar_url = COALESCE(avatar_url, $2) WHERE id = $3',
        [googleId, avatarUrl, userRecord.id]
      );
      userRecord.google_id = googleId;
      if (!userRecord.avatar_url) userRecord.avatar_url = avatarUrl;
    }
  }

  const user = sanitizeUser(userRecord);
  const token = generateToken(user.id);
  return { user, token };
}

export async function updateOnboarding(
  userId: string,
  params: {
    mode_preference?: string;
    pace_min_per_km?: number;
    preferred_distance_km?: number;
    preferred_time_slot?: string;
    running_vibe?: string[];
  }
) {
  const {
    mode_preference = 'both',
    pace_min_per_km = 5.30,
    preferred_distance_km = 5.0,
    preferred_time_slot = 'morning',
    running_vibe = []
  } = params;

  const result = await query(
    `UPDATE users
     SET mode_preference = $1,
         pace_min_per_km = $2,
         preferred_distance_km = $3,
         preferred_time_slot = $4,
         running_vibe = $5,
         onboarding_completed = true,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $6
     RETURNING *`,
    [mode_preference, pace_min_per_km, preferred_distance_km, preferred_time_slot, running_vibe, userId]
  );

  if (result.rows.length === 0) {
    const error: any = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  return sanitizeUser(result.rows[0]);
}
```

In `server/src/routes/auth.routes.ts`, add handlers:
```typescript
import { loginWithGoogleIdToken, updateOnboarding } from '../services/auth.service';

authRouter.post('/google', async (req: Request, res: Response): Promise<void> => {
  const { idToken } = req.body;
  if (!idToken) {
    res.status(400).json({ error: 'Google ID token is required' });
    return;
  }

  try {
    const result = await loginWithGoogleIdToken(idToken);
    res.status(200).json(result);
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Google authentication failed' });
  }
});

authRouter.post('/onboarding', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await updateOnboarding(req.userId!, req.body);
    res.status(200).json({ user });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to complete onboarding' });
  }
});
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd server && npm test`
Expected: All tests in `tests/db.test.ts`, `tests/auth.test.ts`, `tests/onboarding-google.test.ts` PASS.

- [ ] **Step 5: Commit**

```bash
git add server/
git commit -m "feat(backend): add Google OAuth token handler and onboarding endpoint"
```

---

### Task 4: Client Dependencies & Adaptive API Client Setup

**Files:**
- Modify: `package.json`
- Create: `src/api/client.ts`
- Create: `src/types/auth.ts`

**Interfaces:**
- Produces: `apiClient<T>(endpoint: string, options?: RequestInit): Promise<T>`
- Produces: `types/auth.ts` data contracts

- [ ] **Step 1: Install Expo client dependencies**

Run: `npx expo install expo-secure-store expo-auth-session expo-crypto expo-web-browser`
Verify dependencies are added into root `package.json`.

- [ ] **Step 2: Create Auth TypeScript types**

Create `src/types/auth.ts`:
```typescript
export interface User {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  auth_provider: 'local' | 'google';
  onboarding_completed: boolean;
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: 'morning' | 'evening' | 'flexible';
  running_vibe: string[];
  streak_count: number;
  last_lat: number;
  last_lng: number;
  emergency_contact: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface OnboardingParams {
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: 'morning' | 'evening' | 'flexible';
  running_vibe: string[];
}
```

- [ ] **Step 3: Implement Adaptive API Client**

Create `src/api/client.ts`:
```typescript
import Constants from 'expo-constants';
import { Platform } from 'react-native';

let authToken: string | null = null;

export function setApiAuthToken(token: string | null) {
  authToken = token;
}

export function getApiBaseUrl(): string {
  if (Platform.OS === 'web') {
    return 'http://localhost:4000';
  }

  // Resolve hostUri in Expo development
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const ip = hostUri.split(':')[0];
    return `http://${ip}:4000`;
  }

  // Android emulator fallback
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000';
  }

  return 'http://localhost:4000';
}

export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {})
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMsg = data.error || `HTTP error ${response.status}`;
    const error: any = new Error(errorMsg);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data as T;
}
```

- [ ] **Step 4: Verify typecheck passes**

Run: `npx tsc --noEmit`
Expected: 0 errors.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json src/types/ src/api/
git commit -m "feat(client): add auth types and adaptive LAN API client"
```

---

### Task 5: Client AuthContext & Token Secure Storage

**Files:**
- Create: `src/context/auth-context.tsx`
- Create: `src/utils/storage.ts`

**Interfaces:**
- Produces: `AuthProvider` React Context Component
- Produces: `useAuth()` hook with `{ user, token, isLoading, login, register, loginWithGoogle, completeOnboarding, logout }`

- [ ] **Step 1: Implement secure storage wrapper with cross-platform support**

Create `src/utils/storage.ts`:
```typescript
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'runmate_auth_token';

export async function saveAuthToken(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      // Ignore web storage quota or privacy mode errors
    }
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function getAuthToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function removeAuthToken(): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {}
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
```

- [ ] **Step 2: Implement AuthContext & Provider**

Create `src/context/auth-context.tsx`:
```typescript
import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, AuthResponse, OnboardingParams } from '../types/auth';
import { apiRequest, setApiAuthToken } from '../api/client';
import { saveAuthToken, getAuthToken, removeAuthToken } from '../utils/storage';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<void>;
  register: (name: string, email: string, pass: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  completeOnboarding: (params: OnboardingParams) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Rehydrate session on initial mount
  useEffect(() => {
    async function loadStoredAuth() {
      try {
        const storedToken = await getAuthToken();
        if (storedToken) {
          setApiAuthToken(storedToken);
          setToken(storedToken);
          const data = await apiRequest<{ user: User }>('/api/auth/me');
          setUser(data.user);
        }
      } catch (err) {
        // Stale or invalid token
        await removeAuthToken();
        setApiAuthToken(null);
        setToken(null);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    }
    loadStoredAuth();
  }, []);

  async function handleAuthSuccess(authRes: AuthResponse) {
    setApiAuthToken(authRes.token);
    await saveAuthToken(authRes.token);
    setToken(authRes.token);
    setUser(authRes.user);
  }

  async function login(email: string, pass: string) {
    const res = await apiRequest<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password: pass })
    });
    await handleAuthSuccess(res);
  }

  async function register(name: string, email: string, pass: string) {
    const res = await apiRequest<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password: pass })
    });
    await handleAuthSuccess(res);
  }

  async function loginWithGoogle(idToken: string) {
    const res = await apiRequest<AuthResponse>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken })
    });
    await handleAuthSuccess(res);
  }

  async function completeOnboarding(params: OnboardingParams) {
    const res = await apiRequest<{ user: User }>('/api/auth/onboarding', {
      method: 'POST',
      body: JSON.stringify(params)
    });
    setUser(res.user);
  }

  async function logout() {
    await removeAuthToken();
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        register,
        loginWithGoogle,
        completeOnboarding,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
```

- [ ] **Step 3: Verify typecheck passes**

Run: `npx tsc --noEmit`
Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add src/context/ src/utils/
git commit -m "feat(client): implement AuthContext and token storage"
```

---

### Task 6: Client Authentication Screens (Login & Register with Google SSO)

**Files:**
- Create: `src/app/(auth)/_layout.tsx`
- Create: `src/app/(auth)/login.tsx`
- Create: `src/app/(auth)/register.tsx`
- Create: `src/components/google-sign-in-button.tsx`

**Interfaces:**
- Produces: `/(auth)/login` screen route
- Produces: `/(auth)/register` screen route
- Produces: `GoogleSignInButton` component

- [ ] **Step 1: Create GoogleSignInButton component with expo-auth-session**

Create `src/components/google-sign-in-button.tsx`:
```typescript
import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, Alert, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { useAuth } from '../context/auth-context';

WebBrowser.maybeCompleteAuthSession();

export function GoogleSignInButton() {
  const { loginWithGoogle } = useAuth();
  const [loading, setLoading] = React.useState(false);

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || 'dummy-google-client-id.apps.googleusercontent.com',
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
  });

  React.useEffect(() => {
    if (response?.type === 'success') {
      const { id_token } = response.params;
      if (id_token) {
        setLoading(true);
        loginWithGoogle(id_token)
          .catch((err) => {
            Alert.alert('Google Sign-In Error', err.message || 'Failed to authenticate with Google');
          })
          .finally(() => setLoading(false));
      }
    }
  }, [response]);

  const handlePress = async () => {
    if (!process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID) {
      Alert.alert(
        'Google OAuth Notice',
        'Google Client ID is not configured yet in .env. To enable Google Sign-In, add EXPO_PUBLIC_GOOGLE_CLIENT_ID to your environment.'
      );
      return;
    }
    try {
      await promptAsync();
    } catch (err: any) {
      Alert.alert('Google Sign-In Error', err.message || 'Could not launch Google authentication');
    }
  };

  return (
    <TouchableOpacity
      style={styles.googleButton}
      onPress={handlePress}
      disabled={loading || !request}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator color="#0f172a" />
      ) : (
        <View style={styles.content}>
          <Text style={styles.googleIcon}>G</Text>
          <Text style={styles.buttonText}>Continue with Google</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  googleButton: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center'
  },
  googleIcon: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4285F4',
    marginRight: 10
  },
  buttonText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '600'
  }
});
```

- [ ] **Step 2: Create Auth Layout**

Create `src/app/(auth)/_layout.tsx`:
```typescript
import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#0f172a' }
      }}
    />
  );
}
```

- [ ] **Step 3: Create Login Screen**

Create `src/app/(auth)/login.tsx`:
```typescript
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert
} from 'react-native';
import { Link } from 'expo-router';
import { useAuth } from '../../context/auth-context';
import { GoogleSignInButton } from '../../components/google-sign-in-button';

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both email and password.');
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (err: any) {
      setErrorMsg(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.brandTitle}>
            RUN<Text style={styles.accentText}>MATE</Text>
          </Text>
          <Text style={styles.subtitle}>Find your pace. Meet your partner.</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.description}>Sign in to coordinate your next run</Text>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <Text style={styles.inputLabel}>Email Address</Text>
          <TextInput
            style={styles.input}
            placeholder="runner@example.com"
            placeholderTextColor="#64748b"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              setErrorMsg(null);
            }}
          />

          <Text style={styles.inputLabel}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="••••••••"
            placeholderTextColor="#64748b"
            secureTextEntry
            value={password}
            onChangeText={(t) => {
              setPassword(t);
              setErrorMsg(null);
            }}
          />

          <TouchableOpacity
            style={[styles.primaryButton, loading && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#0f172a" />
            ) : (
              <Text style={styles.primaryButtonText}>Sign In</Text>
            )}
          </TouchableOpacity>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <GoogleSignInButton />

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Don't have an account? </Text>
            <Link href="/(auth)/register" asChild>
              <TouchableOpacity>
                <Text style={styles.linkText}>Create Account</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16'
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24
  },
  header: {
    alignItems: 'center',
    marginBottom: 32
  },
  brandTitle: {
    fontSize: 34,
    fontWeight: '900',
    color: '#f8fafc',
    letterSpacing: 2
  },
  accentText: {
    color: '#10b981'
  },
  subtitle: {
    fontSize: 14,
    color: '#94a3b8',
    marginTop: 6
  },
  card: {
    backgroundColor: '#131b2e',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#1e293b'
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#f8fafc'
  },
  description: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 4,
    marginBottom: 20
  },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: '#ef4444',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16
  },
  errorText: {
    color: '#fca5a5',
    fontSize: 13
  },
  inputLabel: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6
  },
  input: {
    backgroundColor: '#0b1120',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: '#f8fafc',
    fontSize: 15,
    marginBottom: 16
  },
  primaryButton: {
    backgroundColor: '#10b981',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8
  },
  buttonDisabled: {
    opacity: 0.6
  },
  primaryButtonText: {
    color: '#022c22',
    fontSize: 16,
    fontWeight: '700'
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#1e293b'
  },
  dividerText: {
    color: '#64748b',
    paddingHorizontal: 12,
    fontSize: 13
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 24
  },
  footerText: {
    color: '#94a3b8',
    fontSize: 14
  },
  linkText: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: '700'
  }
});
```

- [ ] **Step 4: Create Register Screen**

Create `src/app/(auth)/register.tsx`:
```typescript
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from 'react-native';
import { Link } from 'expo-router';
import { useAuth } from '../../context/auth-context';
import { GoogleSignInButton } from '../../components/google-sign-in-button';

export default function RegisterScreen() {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || !password) {
      setErrorMsg('Please fill in all fields.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    try {
      await register(name.trim(), email.trim(), password);
    } catch (err: any) {
      setErrorMsg(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.brandTitle}>
            RUN<Text style={styles.accentText}>MATE</Text>
          </Text>
          <Text style={styles.subtitle}>Join our community of real-world runners</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.description}>Connect with pace partners & date runners</Text>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <Text style={styles.inputLabel}>Full Name</Text>
          <TextInput
            style={styles.input}
            placeholder="Alex Mercer"
            placeholderTextColor="#64748b"
            value={name}
            onChangeText={(t) => {
              setName(t);
              setErrorMsg(null);
            }}
          />

          <Text style={styles.inputLabel}>Email Address</Text>
          <TextInput
            style={styles.input}
            placeholder="runner@example.com"
            placeholderTextColor="#64748b"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              setErrorMsg(null);
            }}
          />

          <Text style={styles.inputLabel}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Minimum 6 characters"
            placeholderTextColor="#64748b"
            secureTextEntry
            value={password}
            onChangeText={(t) => {
              setPassword(t);
              setErrorMsg(null);
            }}
          />

          <Text style={styles.inputLabel}>Confirm Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Re-type password"
            placeholderTextColor="#64748b"
            secureTextEntry
            value={confirmPassword}
            onChangeText={(t) => {
              setConfirmPassword(t);
              setErrorMsg(null);
            }}
          />

          <TouchableOpacity
            style={[styles.primaryButton, loading && styles.buttonDisabled]}
            onPress={handleRegister}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#0f172a" />
            ) : (
              <Text style={styles.primaryButtonText}>Sign Up</Text>
            )}
          </TouchableOpacity>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <GoogleSignInButton />

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <Link href="/(auth)/login" asChild>
              <TouchableOpacity>
                <Text style={styles.linkText}>Sign In</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16'
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24
  },
  header: {
    alignItems: 'center',
    marginBottom: 24
  },
  brandTitle: {
    fontSize: 34,
    fontWeight: '900',
    color: '#f8fafc',
    letterSpacing: 2
  },
  accentText: {
    color: '#10b981'
  },
  subtitle: {
    fontSize: 14,
    color: '#94a3b8',
    marginTop: 6
  },
  card: {
    backgroundColor: '#131b2e',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#1e293b'
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#f8fafc'
  },
  description: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 4,
    marginBottom: 20
  },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: '#ef4444',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16
  },
  errorText: {
    color: '#fca5a5',
    fontSize: 13
  },
  inputLabel: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6
  },
  input: {
    backgroundColor: '#0b1120',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: '#f8fafc',
    fontSize: 15,
    marginBottom: 16
  },
  primaryButton: {
    backgroundColor: '#10b981',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8
  },
  buttonDisabled: {
    opacity: 0.6
  },
  primaryButtonText: {
    color: '#022c22',
    fontSize: 16,
    fontWeight: '700'
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#1e293b'
  },
  dividerText: {
    color: '#64748b',
    paddingHorizontal: 12,
    fontSize: 13
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20
  },
  footerText: {
    color: '#94a3b8',
    fontSize: 14
  },
  linkText: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: '700'
  }
});
```

- [ ] **Step 5: Verify typecheck passes**

Run: `npx tsc --noEmit`
Expected: 0 errors.

- [ ] **Step 6: Commit**

```bash
git add src/app/\(auth\)/ src/components/google-sign-in-button.tsx
git commit -m "feat(client): implement Login and Register screens with Google SSO button"
```

---

### Task 7: Client Onboarding Screen (Athletic & Social Mode Setup)

**Files:**
- Create: `src/app/(auth)/onboarding.tsx`

**Interfaces:**
- Produces: `/(auth)/onboarding` screen route

- [ ] **Step 1: Implement Onboarding screen with Dual-Mode toggle and athletic parameters**

Create `src/app/(auth)/onboarding.tsx`:
```typescript
import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert
} from 'react-native';
import { useAuth } from '../../context/auth-context';

const PACE_OPTIONS = [
  { label: '4:30 min/km (Fast / Sub-25 5K)', value: 4.5 },
  { label: '5:00 min/km (Tempo Pace)', value: 5.0 },
  { label: '5:30 min/km (Comfortable Aerobic)', value: 5.5 },
  { label: '6:00 min/km (Conversational)', value: 6.0 },
  { label: '6:30+ min/km (Easy / Recovery)', value: 6.5 }
];

const DISTANCE_OPTIONS = [3.0, 5.0, 7.5, 10.0, 15.0];

const TIME_SLOTS = [
  { id: 'morning', label: 'Sunrise / Morning (6–8 AM)' },
  { id: 'evening', label: 'Dusk / Evening (5–8 PM)' },
  { id: 'flexible', label: 'Flexible Anytime' }
];

export default function OnboardingScreen() {
  const { user, completeOnboarding } = useAuth();
  const [modePreference, setModePreference] = useState<'pace_partner' | 'running_date' | 'both'>('both');
  const [pace, setPace] = useState(5.5);
  const [distance, setDistance] = useState(5.0);
  const [timeSlot, setTimeSlot] = useState<'morning' | 'evening' | 'flexible'>('morning');
  const [loading, setLoading] = useState(false);

  const handleFinish = async () => {
    setLoading(true);
    try {
      await completeOnboarding({
        mode_preference: modePreference,
        pace_min_per_km: pace,
        preferred_distance_km: distance,
        preferred_time_slot: timeSlot,
        running_vibe: modePreference === 'pace_partner' 
          ? ['#TempoMiles', '#PacePartner']
          : ['#ConversationalPace', '#PostRunCoffee']
      });
    } catch (err: any) {
      Alert.alert('Onboarding Error', err.message || 'Failed to complete profile setup');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.stepBadge}>STEP 1 OF 1</Text>
        <Text style={styles.title}>Runner Calibration</Text>
        <Text style={styles.subtitle}>
          Hey {user?.name || 'Runner'}, let's calibrate your profile so you match with compatible partners.
        </Text>
      </View>

      {/* Intention Selection */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>What is your primary intention?</Text>
        <View style={styles.modeRow}>
          <TouchableOpacity
            style={[
              styles.modeCard,
              modePreference === 'pace_partner' && styles.pacePartnerActive
            ]}
            onPress={() => setModePreference('pace_partner')}
            activeOpacity={0.8}
          >
            <Text style={styles.modeIcon}>⚡</Text>
            <Text style={styles.modeCardTitle}>Pace Partner</Text>
            <Text style={styles.modeCardDesc}>Training, intervals & race preparation</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.modeCard,
              modePreference === 'running_date' && styles.runningDateActive
            ]}
            onPress={() => setModePreference('running_date')}
            activeOpacity={0.8}
          >
            <Text style={styles.modeIcon}>❤️</Text>
            <Text style={styles.modeCardTitle}>Running Date</Text>
            <Text style={styles.modeCardDesc}>Conversational miles & post-run coffee</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[
            styles.bothButton,
            modePreference === 'both' && styles.bothButtonActive
          ]}
          onPress={() => setModePreference('both')}
        >
          <Text
            style={[
              styles.bothButtonText,
              modePreference === 'both' && styles.bothButtonTextActive
            ]}
          >
            I'm open to both modes
          </Text>
        </TouchableOpacity>
      </View>

      {/* Typical Pace */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Your typical cruising pace</Text>
        {PACE_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.value}
            style={[styles.radioOption, pace === opt.value && styles.radioOptionSelected]}
            onPress={() => setPace(opt.value)}
          >
            <View style={[styles.radioDot, pace === opt.value && styles.radioDotSelected]} />
            <Text style={[styles.radioText, pace === opt.value && styles.radioTextSelected]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Distance Preference */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Preferred run distance</Text>
        <View style={styles.chipRow}>
          {DISTANCE_OPTIONS.map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.chip, distance === d && styles.chipActive]}
              onPress={() => setDistance(d)}
            >
              <Text style={[styles.chipText, distance === d && styles.chipTextActive]}>
                {d} km
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Time Slot */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>When do you usually run?</Text>
        {TIME_SLOTS.map((slot) => (
          <TouchableOpacity
            key={slot.id}
            style={[styles.radioOption, timeSlot === slot.id && styles.radioOptionSelected]}
            onPress={() => setTimeSlot(slot.id as any)}
          >
            <View style={[styles.radioDot, timeSlot === slot.id && styles.radioDotSelected]} />
            <Text style={[styles.radioText, timeSlot === slot.id && styles.radioTextSelected]}>
              {slot.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Submit Button */}
      <TouchableOpacity
        style={[styles.submitButton, loading && styles.submitButtonDisabled]}
        onPress={handleFinish}
        disabled={loading}
        activeOpacity={0.8}
      >
        {loading ? (
          <ActivityIndicator color="#022c22" />
        ) : (
          <Text style={styles.submitButtonText}>Ready to Run 🚀</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16'
  },
  content: {
    padding: 24,
    paddingBottom: 48
  },
  header: {
    marginTop: 20,
    marginBottom: 28
  },
  stepBadge: {
    color: '#10b981',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 8
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#f8fafc'
  },
  subtitle: {
    fontSize: 14,
    color: '#94a3b8',
    marginTop: 6,
    lineHeight: 20
  },
  section: {
    backgroundColor: '#131b2e',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#1e293b'
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#f8fafc',
    marginBottom: 16
  },
  modeRow: {
    flexDirection: 'row',
    gap: 12
  },
  modeCard: {
    flex: 1,
    backgroundColor: '#0b1120',
    borderWidth: 1.5,
    borderColor: '#334155',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center'
  },
  pacePartnerActive: {
    borderColor: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.1)'
  },
  runningDateActive: {
    borderColor: '#f43f5e',
    backgroundColor: 'rgba(244, 63, 94, 0.1)'
  },
  modeIcon: {
    fontSize: 26,
    marginBottom: 8
  },
  modeCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#f8fafc',
    marginBottom: 4
  },
  modeCardDesc: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center'
  },
  bothButton: {
    marginTop: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    backgroundColor: '#0b1120'
  },
  bothButtonActive: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.1)'
  },
  bothButtonText: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600'
  },
  bothButtonTextActive: {
    color: '#38bdf8'
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 10,
    backgroundColor: '#0b1120'
  },
  radioOptionSelected: {
    borderColor: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.08)'
  },
  radioDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#64748b',
    marginRight: 12
  },
  radioDotSelected: {
    borderColor: '#10b981',
    backgroundColor: '#10b981'
  },
  radioText: {
    color: '#cbd5e1',
    fontSize: 14
  },
  radioTextSelected: {
    color: '#f8fafc',
    fontWeight: '600'
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0b1120'
  },
  chipActive: {
    borderColor: '#10b981',
    backgroundColor: '#10b981'
  },
  chipText: {
    color: '#cbd5e1',
    fontSize: 14,
    fontWeight: '600'
  },
  chipTextActive: {
    color: '#022c22'
  },
  submitButton: {
    backgroundColor: '#10b981',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 10
  },
  submitButtonDisabled: {
    opacity: 0.6
  },
  submitButtonText: {
    color: '#022c22',
    fontSize: 16,
    fontWeight: '700'
  }
});
```

- [ ] **Step 2: Verify typecheck passes**

Run: `npx tsc --noEmit`
Expected: 0 errors.

- [ ] **Step 3: Commit**

```bash
git add src/app/\(auth\)/onboarding.tsx
git commit -m "feat(client): implement runner calibration onboarding screen"
```

---

### Task 8: Navigation Guarding, Main Layout Integration & End-to-End Verification

**Files:**
- Modify: `src/app/_layout.tsx`
- Modify: `src/app/index.tsx`
- Create: `src/app/(tabs)/_layout.tsx`
- Create: `src/app/(tabs)/index.tsx`

**Interfaces:**
- Connects: `AuthProvider` to Root Expo Router Navigator
- Produces: Dynamic auth redirection:
  - If unauthenticated $\to$ `/(auth)/login`
  - If authenticated & `!onboarding_completed` $\to$ `/(auth)/onboarding`
  - If authenticated & onboarded $\to$ `/(tabs)`

- [ ] **Step 1: Create authenticated tabs layout and home screen with user badge and logout**

Create `src/app/(tabs)/_layout.tsx`:
```typescript
import { Tabs } from 'expo-router';
import { View, StyleSheet } from 'react-native';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: '#090d16' },
        headerTintColor: '#f8fafc',
        tabBarStyle: {
          backgroundColor: '#0f172a',
          borderTopColor: '#1e293b'
        },
        tabBarActiveTintColor: '#10b981',
        tabBarInactiveTintColor: '#64748b'
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Discover',
          headerTitle: 'RunMate'
        }}
      />
    </Tabs>
  );
}
```

Create `src/app/(tabs)/index.tsx`:
```typescript
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useAuth } from '../../context/auth-context';

export default function DiscoverScreen() {
  const { user, logout } = useAuth();

  const isPaceMode = user?.mode_preference === 'pace_partner';
  const themeColor = isPaceMode ? '#10b981' : '#f43f5e';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={[styles.profileCard, { borderColor: themeColor }]}>
        <View style={styles.avatarRow}>
          <View style={[styles.avatarPlaceholder, { backgroundColor: themeColor }]}>
            <Text style={styles.avatarLetter}>
              {user?.name ? user.name.charAt(0).toUpperCase() : 'R'}
            </Text>
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName}>{user?.name}</Text>
            <Text style={styles.userEmail}>{user?.email}</Text>
            <View style={styles.badgeRow}>
              <View style={[styles.modeBadge, { backgroundColor: `${themeColor}22` }]}>
                <Text style={[styles.modeBadgeText, { color: themeColor }]}>
                  {user?.mode_preference === 'pace_partner'
                    ? '⚡ Pace Partner'
                    : user?.mode_preference === 'running_date'
                    ? '❤️ Running Date'
                    : '⚡❤️ Dual Mode'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Target Pace</Text>
            <Text style={styles.statValue}>{user?.pace_min_per_km} min/km</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Target Dist</Text>
            <Text style={styles.statValue}>{user?.preferred_distance_km} km</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Time Slot</Text>
            <Text style={styles.statValue}>{user?.preferred_time_slot}</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.logoutButton} onPress={logout} activeOpacity={0.8}>
          <Text style={styles.logoutButtonText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16'
  },
  content: {
    padding: 20
  },
  profileCard: {
    backgroundColor: '#131b2e',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1.5
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20
  },
  avatarPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16
  },
  avatarLetter: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#022c22'
  },
  userInfo: {
    flex: 1
  },
  userName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#f8fafc'
  },
  userEmail: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 2
  },
  badgeRow: {
    flexDirection: 'row',
    marginTop: 8
  },
  modeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8
  },
  modeBadgeText: {
    fontSize: 12,
    fontWeight: '700'
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#0b1120',
    borderRadius: 14,
    padding: 16,
    marginBottom: 20
  },
  statBox: {
    alignItems: 'center',
    flex: 1
  },
  statLabel: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 4
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#f8fafc'
  },
  logoutButton: {
    backgroundColor: '#1e293b',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center'
  },
  logoutButtonText: {
    color: '#ef4444',
    fontSize: 15,
    fontWeight: '600'
  }
});
```

- [ ] **Step 2: Update Root Navigation Guard in `src/app/_layout.tsx`**

Update `src/app/_layout.tsx`:
```typescript
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import 'react-native-reanimated';

import { useColorScheme } from '../hooks/use-color-scheme';
import { AuthProvider, useAuth } from '../context/auth-context';

function RootNavigationLayout() {
  const { user, token, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!token || !user) {
      if (!inAuthGroup) {
        router.replace('/(auth)/login');
      }
    } else if (!user.onboarding_completed) {
      if (segments[1] !== 'onboarding') {
        router.replace('/(auth)/onboarding');
      }
    } else {
      if (inAuthGroup) {
        router.replace('/(tabs)');
      }
    }
  }, [user, token, isLoading, segments]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ThemeProvider value={DarkTheme}>
      <AuthProvider>
        <RootNavigationLayout />
      </AuthProvider>
      <StatusBar style="light" />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: '#090d16',
    alignItems: 'center',
    justifyContent: 'center'
  }
});
```

- [ ] **Step 3: Update `src/app/index.tsx` entry redirect**

Update `src/app/index.tsx`:
```typescript
import { Redirect } from 'expo-router';

export default function Index() {
  return <Redirect href="/(tabs)" />;
}
```

- [ ] **Step 4: Run full verification suite**

Run:
1. `cd server && npm test`
2. `npx tsc --noEmit`
3. `npx expo lint`

Expected: All backend tests pass, client TypeScript typechecking has 0 errors.

- [ ] **Step 5: Commit**

```bash
git add src/app/
git commit -m "feat(navigation): integrate AuthProvider with root Expo Router navigation guards"
```
