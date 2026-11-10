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
