import { MongoClient, Db, Collection, MongoServerError, type MongoClientOptions } from 'mongodb';
import { runMigrations } from './migrations';

export interface StravaStats {
  verified_avg_pace_min_per_km: number;
  longest_run_km: number;
  best_5k_sec: number | null;
  best_10k_sec: number | null;
  activities_synced: number;
  total_distance_km: number;
  last_synced_at: Date;
}

export interface UserDoc {
  id: string;
  email: string;
  password_hash: string | null;
  name: string;
  avatar_url: string | null;
  avatar_thumbnail_url?: string | null;
  auth_provider: 'local' | 'google';
  google_id: string | null;
  onboarding_completed: boolean;
  bio: string;
  age?: number;
  gender: string;
  mode_preference: 'pace_partner' | 'running_date' | 'both';
  pace_min_per_km: number;
  preferred_distance_km: number;
  preferred_time_slot: 'morning' | 'evening' | 'flexible';
  running_vibe: string[];
  streak_count: number;
  reputation_score?: number;
  total_runs_completed?: number;
  endorsement_counts?: Record<string, number>;
  strava_verified?: boolean;
  strava_athlete_id?: string | null;
  strava_stats?: StravaStats | null;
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
  message?: string;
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
  elevation_m?: number;
}

export interface SurfaceBreakdown {
  road_pct: number;
  trail_pct: number;
  track_pct?: number;
}

export interface RouteDoc {
  id: string;
  creator_id: string | null;
  title: string;
  description: string;
  distance_km: number;
  surface_type: string;
  surface_breakdown?: SurfaceBreakdown;
  elevation_gain_m: number;
  elevation_profile?: number[];
  location_name: string;
  waypoints: RouteWaypoint[];
  source?: 'curated' | 'custom' | 'gpx';
  is_public: boolean;
  created_at: Date;
}

export interface RunReviewDoc {
  id: string;
  invite_id: string;
  reviewer_id: string;
  reviewee_id: string;
  pace_accuracy: 'faster' | 'spot_on' | 'slower';
  endorsements: string[];
  notes: string;
  created_at: Date;
}

export interface CafePartnerDoc {
  id: string;
  name: string;
  brand: string;
  address: string;
  lat: number;
  lng: number;
  logo_url: string;
  discount_pct: number;
  perk_label: string;
  active: boolean;
}

export interface VoucherDoc {
  id: string;
  code: string;
  user_id: string;
  invite_id: string;
  cafe_id: string;
  cafe_name: string;
  cafe_address: string;
  cafe_logo_url: string;
  discount_pct: number;
  perk_label: string;
  distance_to_spot_km: number;
  redeemed: boolean;
  redeemed_at: Date | null;
  expires_at: Date;
  created_at: Date;
}

export interface SafetyTimerDoc {
  id: string;
  user_id: string;
  invite_id: string | null;
  partner_name: string;
  meeting_spot: string;
  duration_minutes: number;
  grace_minutes: number;
  emergency_contact: string;
  last_lat: number;
  last_lng: number;
  status: 'active' | 'alerted' | 'acknowledged' | 'dispatched' | 'completed' | 'cancelled';
  expires_at: Date;
  grace_expires_at: Date;
  alerted_at: Date | null;
  acknowledged_at: Date | null;
  dispatched_at: Date | null;
  dispatch_payload: string | null;
  dispatch_attempts?: number;
  dispatch_retry_at?: Date;
  dispatch_failed?: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface MigrationDoc {
  id: string;
  description: string;
  applied_at: Date;
}

interface MemoryServerHandle {
  stop: () => Promise<boolean>;
  getUri: () => string;
}

let client: MongoClient | null = null;
let db: Db | null = null;
let memoryServer: MemoryServerHandle | null = null;
let activeDbMode: 'cloud' | 'local' | 'memory' = 'local';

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

function resolveMongoOptions(isMemory: boolean): MongoClientOptions {
  const maxPoolSize = Number(process.env.MONGODB_MAX_POOL_SIZE) || 20;
  const minPoolSize = Number(process.env.MONGODB_MIN_POOL_SIZE) || (isMemory ? 0 : 2);
  const serverSelectionTimeoutMS = Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS) || 5000;
  const socketTimeoutMS = Number(process.env.MONGODB_SOCKET_TIMEOUT_MS) || 30000;

  return {
    maxPoolSize,
    minPoolSize,
    serverSelectionTimeoutMS,
    socketTimeoutMS,
    retryWrites: true,
  };
}

export async function getDb(): Promise<Db> {
  if (db) return db;

  const configuredUri = process.env.MONGODB_URI?.trim();
  let uri = configuredUri || (process.env.NODE_ENV === 'test' ? 'memory://' : 'mongodb://127.0.0.1:27017/pace');
  const isMemory = uri === 'memory://';

  if (isMemory) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    activeDbMode = 'memory';
  } else if (uri.startsWith('mongodb+srv://')) {
    activeDbMode = 'cloud';
  } else {
    activeDbMode = 'local';
  }

  client = new MongoClient(uri, resolveMongoOptions(isMemory));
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

export function runReviewsCollection(): Collection<RunReviewDoc> {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db.collection<RunReviewDoc>('run_reviews');
}

export function cafePartnersCollection(): Collection<CafePartnerDoc> {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db.collection<CafePartnerDoc>('cafe_partners');
}

export function vouchersCollection(): Collection<VoucherDoc> {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db.collection<VoucherDoc>('vouchers');
}

export function safetyTimersCollection(): Collection<SafetyTimerDoc> {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db.collection<SafetyTimerDoc>('safety_timers');
}

export function migrationsCollection(): Collection<MigrationDoc> {
  if (!db) throw new Error('Database not initialized. Call initDb() first.');
  return db.collection<MigrationDoc>('migrations');
}

export async function initDb(): Promise<void> {
  await getDb();
  await runMigrations();
}

export async function checkDbHealth(): Promise<{
  ok: boolean;
  latencyMs: number;
  mode: 'cloud' | 'local' | 'memory';
}> {
  const startedAt = Date.now();
  try {
    if (!db) {
      return { ok: false, latencyMs: 0, mode: activeDbMode };
    }
    const ping = await db.command({ ping: 1 });
    return {
      ok: ping.ok === 1,
      latencyMs: Date.now() - startedAt,
      mode: activeDbMode,
    };
  } catch {
    return { ok: false, latencyMs: Date.now() - startedAt, mode: activeDbMode };
  }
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
