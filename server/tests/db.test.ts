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
