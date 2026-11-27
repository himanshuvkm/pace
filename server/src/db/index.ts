import { MongoClient, Db, Collection, MongoServerError } from 'mongodb';

export interface UserDoc {
  id: string;
  email: string;
  password_hash: string | null;
  name: string;
  avatar_url: string | null;
  auth_provider: 'local' | 'google';
  google_id: string | null;
  onboarding_completed: boolean;
  bio: string;
  gender: string;
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: 'morning' | 'evening' | 'flexible';
  running_vibe: string[];
  streak_count: number;
  last_lat: number;
  last_lng: number;
  emergency_contact: string;
  push_token: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface RunInviteDoc {
  id: string;
  sender_id: string;
  receiver_id: string;
  run_mode: 'pace_partner' | 'running_date';
  target_date: string;
  target_time: string;
  meeting_spot_name: string;
  meeting_lat: number;
  meeting_lng: number;
  planned_distance_km: number;
  post_run_plan: string | null;
  route_id: string | null;
  status: 'pending' | 'accepted' | 'arrived_at_spot' | 'declined' | 'completed';
  sender_arrived: boolean;
  receiver_arrived: boolean;
  sender_arrived_at: Date | null;
  receiver_arrived_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface ChatMessageDoc {
  id: string;
  invite_id: string;
  sender_id: string;
  content: string;
  sent_at: Date;
}

export interface RouteWaypoint {
  lat: number;
  lng: number;
  label?: string;
}

export interface RouteDoc {
  id: string;
  creator_id: string | null;
  title: string;
  description: string;
  distance_km: number;
  surface_type: string;
  elevation_gain_m: number;
  location_name: string;
  waypoints: RouteWaypoint[];
  is_public: boolean;
  created_at: Date;
}

interface MemoryServerHandle {
  stop: () => Promise<boolean>;
  getUri: () => string;
}

let client: MongoClient | null = null;
let db: Db | null = null;
let memoryServer: MemoryServerHandle | null = null;

function resolveDbName(uri: string): string {
  if (process.env.MONGODB_DB_NAME?.trim()) {
    return process.env.MONGODB_DB_NAME.trim();
  }
  try {
    const parsed = new URL(uri);
    const dbPath = parsed.pathname.replace(/^\//, '').trim();
    if (dbPath) return dbPath;
  } catch {
    // Fallback to default database name
  }
  return 'pace';
}

export async function getDb(): Promise<Db> {
  if (db) return db;

  let uri = process.env.MONGODB_URI?.trim() || 'mongodb://127.0.0.1:27017/pace';

  if (uri === 'memory://') {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
  }

  client = new MongoClient(uri);
  await client.connect();
  db = client.db(resolveDbName(uri));
  return db;
}

export function usersCollection(): Collection<UserDoc> {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db.collection<UserDoc>('users');
}

export function invitesCollection(): Collection<RunInviteDoc> {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db.collection<RunInviteDoc>('run_invites');
}

export function chatMessagesCollection(): Collection<ChatMessageDoc> {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db.collection<ChatMessageDoc>('chat_messages');
}

export function routesCollection(): Collection<RouteDoc> {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db.collection<RouteDoc>('routes');
}

export async function initDb(): Promise<void> {
  await getDb();

  await Promise.all([
    usersCollection().createIndex({ id: 1 }, { unique: true }),
    usersCollection().createIndex({ email: 1 }, { unique: true }),
    usersCollection().createIndex(
      { google_id: 1 },
      { unique: true, partialFilterExpression: { google_id: { $type: 'string' } } }
    ),
    usersCollection().createIndex({ onboarding_completed: 1 }),

    invitesCollection().createIndex({ id: 1 }, { unique: true }),
    invitesCollection().createIndex({ sender_id: 1, created_at: -1 }),
    invitesCollection().createIndex({ receiver_id: 1, created_at: -1 }),

    chatMessagesCollection().createIndex({ id: 1 }, { unique: true }),
    chatMessagesCollection().createIndex({ invite_id: 1, sent_at: 1 }),

    routesCollection().createIndex({ id: 1 }, { unique: true }),
    routesCollection().createIndex({ is_public: 1, created_at: -1 }),
  ]);
}

export async function closeDb(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export function isDuplicateKeyError(error: unknown): boolean {
  if (error instanceof MongoServerError && error.code === 11000) {
    return true;
  }
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === 11000;
}
