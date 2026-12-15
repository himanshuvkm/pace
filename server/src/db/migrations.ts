import {
  cafePartnersCollection,
  chatMessagesCollection,
  invitesCollection,
  migrationsCollection,
  routesCollection,
  runReviewsCollection,
  safetyTimersCollection,
  usersCollection,
  vouchersCollection,
} from './index';

export interface MigrationDefinition {
  id: string;
  description: string;
  up: () => Promise<void>;
}

const MIGRATIONS: MigrationDefinition[] = [
  {
    id: '001_core_collections_and_indexes',
    description: 'Create core indexes for users, run_invites, chat_messages, and routes',
    up: async () => {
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
    },
  },
  {
    id: '002_post_run_reviews_and_vouchers',
    description: 'Create indexes for run_reviews, cafe_partners, vouchers and backfill user reputation fields',
    up: async () => {
      await Promise.all([
        runReviewsCollection().createIndex({ id: 1 }, { unique: true }),
        runReviewsCollection().createIndex({ invite_id: 1, reviewer_id: 1 }, { unique: true }),
        runReviewsCollection().createIndex({ reviewee_id: 1, created_at: -1 }),

        cafePartnersCollection().createIndex({ id: 1 }, { unique: true }),
        cafePartnersCollection().createIndex({ active: 1 }),

        vouchersCollection().createIndex({ id: 1 }, { unique: true }),
        vouchersCollection().createIndex({ code: 1 }, { unique: true }),
        vouchersCollection().createIndex({ invite_id: 1, user_id: 1 }, { unique: true }),
        vouchersCollection().createIndex({ user_id: 1, created_at: -1 }),

        usersCollection().updateMany(
          { reputation_score: { $exists: false } },
          { $set: { reputation_score: 100, total_runs_completed: 0, endorsement_counts: {} } }
        ),
      ]);
    },
  },
  {
    id: '003_strava_and_safety_timers',
    description: 'Create indexes for safety_timers and Strava athlete verification fields',
    up: async () => {
      await Promise.all([
        usersCollection().createIndex(
          { strava_athlete_id: 1 },
          { partialFilterExpression: { strava_athlete_id: { $type: 'string' } } }
        ),
        usersCollection().updateMany(
          { strava_verified: { $exists: false } },
          { $set: { strava_verified: false } }
        ),

        safetyTimersCollection().createIndex({ id: 1 }, { unique: true }),
        safetyTimersCollection().createIndex({ user_id: 1, status: 1, created_at: -1 }),
        safetyTimersCollection().createIndex({ invite_id: 1, status: 1 }),
      ]);
    },
  },
];

export async function runMigrations(): Promise<string[]> {
  await migrationsCollection().createIndex({ id: 1 }, { unique: true });

  const appliedDocs = await migrationsCollection()
    .find({}, { projection: { _id: 0, id: 1 } })
    .toArray();
  const appliedIds = new Set(appliedDocs.map((m) => m.id));

  const newlyApplied: string[] = [];

  for (const migration of MIGRATIONS) {
    if (appliedIds.has(migration.id)) {
      continue;
    }

    await migration.up();
    await migrationsCollection().updateOne(
      { id: migration.id },
      {
        $setOnInsert: {
          id: migration.id,
          description: migration.description,
          applied_at: new Date(),
        },
      },
      { upsert: true }
    );
    newlyApplied.push(migration.id);
  }

  return newlyApplied;
}

export async function getAppliedMigrations() {
  return migrationsCollection()
    .find({}, { projection: { _id: 0 } })
    .sort({ id: 1 })
    .toArray();
}
