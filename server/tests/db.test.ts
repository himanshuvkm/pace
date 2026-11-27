import { initDb, getDb, closeDb, usersCollection, invitesCollection, chatMessagesCollection, routesCollection } from '../src/db';

describe('Database Adapter', () => {
  beforeAll(() => {
    process.env.MONGODB_URI = 'memory://';
  });

  afterAll(async () => {
    await closeDb();
  });

  it('initializes indexes and connects to MongoDB', async () => {
    await initDb();
    const db = await getDb();
    const ping = await db.command({ ping: 1 });
    expect(ping.ok).toBe(1);

    const userIndexes = await usersCollection().indexes();
    const inviteIndexes = await invitesCollection().indexes();
    const chatIndexes = await chatMessagesCollection().indexes();
    const routeIndexes = await routesCollection().indexes();

    expect(userIndexes.some((idx) => idx.name === 'email_1')).toBe(true);
    expect(inviteIndexes.some((idx) => idx.name === 'id_1')).toBe(true);
    expect(chatIndexes.some((idx) => idx.name === 'invite_id_1_sent_at_1')).toBe(true);
    expect(routeIndexes.some((idx) => idx.name === 'is_public_1_created_at_-1')).toBe(true);
  });
});
