import { getDb } from '../db';

export async function excludedPartners(userId: string) {
  const db = await getDb();
  const rows = await db
    .collection('runner_blocks')
    .find({ $or: [{ owner: userId }, { target: userId }] })
    .toArray();
  return new Set(rows.map((row) => String(row.owner === userId ? row.target : row.owner)));
}

export async function checkContact(a: string, b: string) {
  if ((await excludedPartners(a)).has(b)) {
    throw Object.assign(new Error('Contact unavailable'), { status: 403 });
  }
}
