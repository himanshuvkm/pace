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

export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const client = await getDb();
  return client.query<T>(sql, params);
}

export async function initDb(): Promise<void> {
  const candidates = [
    path.resolve(process.cwd(), 'src/db/schema.sql'),
    path.resolve(__dirname, 'schema.sql'),
    path.resolve(__dirname, '../../src/db/schema.sql'),
  ];
  const schemaPath = candidates.find((candidate) => fs.existsSync(candidate));
  if (!schemaPath) throw new Error('Could not find server/src/db/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const client = await getDb();
  await client.exec(schemaSql);

  // Incremental migrations for schema evolutions
  await client.exec(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS push_token TEXT;
    ALTER TABLE run_invites ADD COLUMN IF NOT EXISTS sender_arrived BOOLEAN NOT NULL DEFAULT false;
    ALTER TABLE run_invites ADD COLUMN IF NOT EXISTS receiver_arrived BOOLEAN NOT NULL DEFAULT false;
    ALTER TABLE run_invites ADD COLUMN IF NOT EXISTS sender_arrived_at TIMESTAMP WITH TIME ZONE;
    ALTER TABLE run_invites ADD COLUMN IF NOT EXISTS receiver_arrived_at TIMESTAMP WITH TIME ZONE;
  `);
}

export async function closeDb(): Promise<void> {
  if (db) {
    await db.close();
    db = null;
  }
}
