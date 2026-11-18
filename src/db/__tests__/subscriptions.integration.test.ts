import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  closeDatabase,
  DatabaseConnection,
  getDatabase,
  initializeDatabase,
  setDatabaseConnectionFactory,
  SQLitePrimitive,
  SQLiteRunResultInfo,
} from '../database';
import {
  getDatabaseSchemaVersion,
  LATEST_SCHEMA_VERSION,
  MIGRATIONS,
  Migration,
  runMigrations,
} from '../migrations';
import {
  archiveSubscription,
  createNotificationJob,
  createSubscription,
  deleteSubscription,
  DuplicateRecordError,
  getAllSubscriptions,
  getNotificationJobsForSubscription,
  getSubscriptionById,
  getSubscriptionCount,
  getSubscriptionsByStatus,
  getUpcomingSubscriptions,
  pauseSubscription,
  resumeSubscription,
  SubscriptionNotFoundError,
  updateSubscription,
} from '../subscriptions';
import { SubscriptionValidationError } from '../../utils/validation';

/**
 * Wraps Node.js built-in SQLite (`node:sqlite` DatabaseSync) in the `DatabaseConnection` interface
 * so repository and migration integration tests execute against a real SQLite engine.
 */
function createNodeSQLiteConnection(filename = ':memory:'): DatabaseConnection {
  const rawDb = new DatabaseSync(filename);
  let txDepth = 0;

  return {
    async execAsync(sql: string): Promise<void> {
      rawDb.exec(sql);
    },
    async runAsync(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<SQLiteRunResultInfo> {
      const stmt = rawDb.prepare(sql);
      const result = stmt.run(...params);
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },
    async getFirstAsync<T>(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<T | null> {
      const stmt = rawDb.prepare(sql);
      const row = stmt.get(...params) as T | undefined;
      return row ?? null;
    },
    async getAllAsync<T>(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<T[]> {
      const stmt = rawDb.prepare(sql);
      return stmt.all(...params) as T[];
    },
    async withTransactionAsync(task: () => Promise<void>): Promise<void> {
      txDepth += 1;
      const savepointName = `sp_${txDepth}`;
      if (txDepth === 1) {
        rawDb.exec('BEGIN;');
      } else {
        rawDb.exec(`SAVEPOINT ${savepointName};`);
      }

      try {
        await task();
        if (txDepth === 1) {
          rawDb.exec('COMMIT;');
        } else {
          rawDb.exec(`RELEASE SAVEPOINT ${savepointName};`);
        }
      } catch (err) {
        if (txDepth === 1) {
          rawDb.exec('ROLLBACK;');
        } else {
          rawDb.exec(`ROLLBACK TO SAVEPOINT ${savepointName};`);
          rawDb.exec(`RELEASE SAVEPOINT ${savepointName};`);
        }
        throw err;
      } finally {
        txDepth -= 1;
      }
    },
    async closeAsync(): Promise<void> {
      rawDb.close();
    },
  };
}

describe('SubTrack Phase 2 — SQLite Database & Repository Integration Tests', () => {
  beforeEach(async () => {
    setDatabaseConnectionFactory(async () => createNodeSQLiteConnection(':memory:'));
    await initializeDatabase();
  });

  afterEach(async () => {
    await closeDatabase();
  });

  it('1. Creates a subscription in integer minor currency units (paise)', async () => {
    const created = await createSubscription({
      name: 'Netflix Premium',
      amountMinor: 64900,
      currency: 'INR',
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
      reminderDays: 3,
      cancellationNotes: 'Cancel via Account Settings',
      cancellationUrl: 'https://www.netflix.com/cancelplan',
    });

    assert.ok(created.id);
    assert.equal(created.name, 'Netflix Premium');
    assert.equal(created.amount_minor, 64900);
    assert.equal(created.amountMinor, 64900);
    assert.equal(created.amount, 649);
    assert.equal(created.currency, 'INR');
    assert.equal(created.category, 'entertainment');
    assert.equal(created.billing_interval, 1);
    assert.equal(created.billing_unit, 'month');
    assert.equal(created.next_renewal_date, '2026-12-01');
    assert.equal(created.status, 'active');
    assert.equal(created.reminder_days, 3);
    assert.equal(created.cancellation_notes, 'Cancel via Account Settings');
    assert.equal(created.cancellation_url, 'https://www.netflix.com/cancelplan');
  });

  it('2. Reads a subscription by ID', async () => {
    const created = await createSubscription({
      name: 'Apple Music Individual',
      amountMinor: 9900,
      currency: 'INR',
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-03',
    });

    const fetched = await getSubscriptionById(created.id);
    assert.ok(fetched);
    assert.equal(fetched.id, created.id);
    assert.equal(fetched.amount_minor, 9900);
    assert.equal(fetched.name, 'Apple Music Individual');
  });

  it('3. Updates a subscription amount and advances updated_at', async () => {
    const created = await createSubscription({
      name: 'Spotify Duo',
      amountMinor: 14900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-10',
    });

    const updated = await updateSubscription(created.id, {
      amountMinor: 17900,
    });

    assert.equal(updated.amount_minor, 17900);
    assert.equal(updated.amount, 179);
    assert.equal(updated.created_at, created.created_at);
    assert.ok(
      updated.updated_at > created.updated_at,
      `Expected updated_at (${updated.updated_at}) > created_at (${created.created_at})`
    );
  });

  it('4. Pauses and resumes a subscription and updates status counts', async () => {
    const created = await createSubscription({
      name: 'YouTube Premium',
      amountMinor: 14900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
    });

    assert.equal(await getSubscriptionCount('active'), 1);

    const paused = await pauseSubscription(created.id);
    assert.equal(paused.status, 'paused');
    assert.equal(await getSubscriptionCount('active'), 0);
    assert.equal(await getSubscriptionCount('paused'), 1);

    const resumed = await resumeSubscription(created.id);
    assert.equal(resumed.status, 'active');
    assert.equal(await getSubscriptionCount('active'), 1);
  });

  it('5. Archives a subscription and filters by archived status', async () => {
    const created = await createSubscription({
      name: 'Legacy Cloud Plan',
      amountMinor: 29900,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-08',
    });

    const archived = await archiveSubscription(created.id);
    assert.equal(archived.status, 'archived');
    assert.equal(await getSubscriptionCount('archived'), 1);

    const archivedList = await getSubscriptionsByStatus('archived');
    assert.equal(archivedList.length, 1);
    assert.equal(archivedList[0].id, created.id);
  });

  it('6. Deletes a subscription and removes it from queries', async () => {
    const created = await createSubscription({
      name: 'iCloud+ 50GB',
      amountMinor: 7500,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-15',
    });

    const deleted = await deleteSubscription(created.id);
    assert.equal(deleted, true);

    const afterDelete = await getSubscriptionById(created.id);
    assert.equal(afterDelete, null);
    assert.equal(await getSubscriptionCount(), 0);
  });

  it('7. Rejects invalid values at validation and database constraint levels', async () => {
    // Empty name
    await assert.rejects(
      () =>
        createSubscription({
          name: '   ',
          amountMinor: 19900,
          category: 'entertainment',
          billingUnit: 'month',
          nextRenewalDate: '2026-12-01',
        }),
      SubscriptionValidationError
    );

    // Non-positive amount
    await assert.rejects(
      () =>
        createSubscription({
          name: 'Invalid Price Plan',
          amountMinor: 0,
          category: 'entertainment',
          billingUnit: 'month',
          nextRenewalDate: '2026-12-01',
        }),
      SubscriptionValidationError
    );

    // Invalid calendar date (February 30)
    await assert.rejects(
      () =>
        createSubscription({
          name: 'Invalid Date Plan',
          amountMinor: 29900,
          category: 'entertainment',
          billingUnit: 'month',
          nextRenewalDate: '2026-02-30',
        }),
      SubscriptionValidationError
    );

    // Negative reminder days
    await assert.rejects(
      () =>
        createSubscription({
          name: 'Negative Reminder',
          amountMinor: 29900,
          category: 'entertainment',
          billingUnit: 'month',
          nextRenewalDate: '2026-12-01',
          reminderDays: -2,
        }),
      SubscriptionValidationError
    );

    // Direct SQLite CHECK constraint verification
    const db = await getDatabase();
    await assert.rejects(() =>
      db.runAsync(
        `INSERT INTO subscriptions (
          id, name, amount_minor, currency, category, billing_interval,
          billing_unit, next_renewal_date, status, reminder_days, created_at, updated_at
        ) VALUES ('bad-row', 'Bad', -100, 'INR', 'entertainment', 1, 'month', '2026-12-01', 'active', 3, '2026-11-18T00:00:00Z', '2026-11-18T00:00:00Z');`
      )
    );
  });

  it('8. Sorts upcoming active subscriptions by renewal date and excludes paused/archived records', async () => {
    await createSubscription({
      name: 'Later Renewal',
      amountMinor: 49900,
      category: 'productivity',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-20',
      status: 'active',
    });

    await createSubscription({
      name: 'Earliest Renewal',
      amountMinor: 19900,
      category: 'music',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-02',
      status: 'active',
    });

    await createSubscription({
      name: 'Middle Renewal',
      amountMinor: 29900,
      category: 'cloud_storage',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-09',
      status: 'active',
    });

    await createSubscription({
      name: 'Paused Earlier Renewal',
      amountMinor: 99900,
      category: 'entertainment',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'paused',
    });

    await createSubscription({
      name: 'Archived Earlier Renewal',
      amountMinor: 89900,
      category: 'utilities',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'archived',
    });

    const upcoming = await getUpcomingSubscriptions(10);
    assert.equal(upcoming.length, 3);
    assert.deepEqual(
      upcoming.map((s) => s.name),
      ['Earliest Renewal', 'Middle Renewal', 'Later Renewal']
    );

    const limited = await getUpcomingSubscriptions(2);
    assert.equal(limited.length, 2);
    assert.deepEqual(
      limited.map((s) => s.name),
      ['Earliest Renewal', 'Middle Renewal']
    );
  });

  it('9. Persists subscriptions across database close and file reconnection', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'subtrack-sqlite-test-'));
    const dbFilePath = path.join(tempDir, 'subtrack-persist.db');

    try {
      await closeDatabase();
      setDatabaseConnectionFactory(async () => createNodeSQLiteConnection(dbFilePath));
      await initializeDatabase();

      const created = await createSubscription({
        name: 'Persistent Plan',
        amountMinor: 59900,
        category: 'education',
        billingInterval: 1,
        billingUnit: 'year',
        nextRenewalDate: '2027-01-15',
      });

      // Close connection completely and reconnect to the same SQLite file on disk
      await closeDatabase();
      setDatabaseConnectionFactory(async () => createNodeSQLiteConnection(dbFilePath));
      await initializeDatabase();

      const reloaded = await getSubscriptionById(created.id);
      assert.ok(reloaded);
      assert.equal(reloaded.id, created.id);
      assert.equal(reloaded.name, 'Persistent Plan');
      assert.equal(reloaded.amount_minor, 59900);
      assert.equal(reloaded.billing_unit, 'year');
    } finally {
      await closeDatabase();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('10. Runs migrations idempotently without losing existing user data', async () => {
    const db = await getDatabase();
    const created = await createSubscription({
      name: 'Idempotent Check Plan',
      amountMinor: 12900,
      category: 'utilities',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-11',
    });

    const versionBefore = await getDatabaseSchemaVersion(db);
    assert.equal(versionBefore, LATEST_SCHEMA_VERSION);

    // Run migrations repeatedly
    const versionAfterFirstRepeat = await runMigrations(db, MIGRATIONS);
    const versionAfterSecondRepeat = await runMigrations(db, MIGRATIONS);

    assert.equal(versionAfterFirstRepeat, LATEST_SCHEMA_VERSION);
    assert.equal(versionAfterSecondRepeat, LATEST_SCHEMA_VERSION);

    const all = await getAllSubscriptions();
    assert.equal(all.length, 1);
    assert.equal(all[0].id, created.id);
  });

  it('11. Rolls back transactions atomically on failure and preserves schema version', async () => {
    const db = await getDatabase();
    const initialVersion = await getDatabaseSchemaVersion(db);

    const failingMigrations: ReadonlyArray<Migration> = [
      ...MIGRATIONS,
      {
        version: initialVersion + 1,
        name: '002_failing_migration',
        up: async (conn) => {
          await conn.execAsync('CREATE TABLE temp_test_rollback (id TEXT PRIMARY KEY);');
          throw new Error('Simulated migration failure');
        },
      },
    ];

    await assert.rejects(() => runMigrations(db, failingMigrations), /Simulated migration failure/);

    // Verify user_version did NOT advance and temp_test_rollback table was rolled back
    const versionAfterFailure = await getDatabaseSchemaVersion(db);
    assert.equal(versionAfterFailure, initialVersion);

    const tableCheck = await db.getFirstAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'temp_test_rollback';"
    );
    assert.equal(tableCheck, null);
  });

  it('12. Enforces foreign-key ON DELETE CASCADE behavior on notification_jobs when subscription is deleted', async () => {
    const sub = await createSubscription({
      name: 'Reminder Cascade Plan',
      amountMinor: 39900,
      category: 'fitness',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-18',
    });

    const job = await createNotificationJob({
      subscriptionId: sub.id,
      occurrenceDate: '2026-12-18',
      notificationId: 'expo-notif-101',
    });
    assert.equal(job.subscription_id, sub.id);

    const jobsBeforeDelete = await getNotificationJobsForSubscription(sub.id);
    assert.equal(jobsBeforeDelete.length, 1);

    await deleteSubscription(sub.id);
    const jobsAfterDelete = await getNotificationJobsForSubscription(sub.id);
    assert.equal(jobsAfterDelete.length, 0);
  });

  it('15. Prevents duplicate notification_jobs records for the same subscription and occurrence_date', async () => {
    const sub = await createSubscription({
      name: 'Duplicate Job Guard Plan',
      amountMinor: 19900,
      category: 'productivity',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-25',
    });

    await createNotificationJob({
      subscriptionId: sub.id,
      occurrenceDate: '2026-12-25',
      notificationId: 'expo-notif-first',
    });

    await assert.rejects(
      () =>
        createNotificationJob({
          subscriptionId: sub.id,
          occurrenceDate: '2026-12-25',
          notificationId: 'expo-notif-duplicate',
        }),
      DuplicateRecordError
    );
  });

  it('13. Handles nonexistent subscription IDs predictably', async () => {
    const missing = await getSubscriptionById('nonexistent-uuid');
    assert.equal(missing, null);

    const deletedMissing = await deleteSubscription('nonexistent-uuid');
    assert.equal(deletedMissing, false);

    await assert.rejects(
      () => updateSubscription('nonexistent-uuid', { amountMinor: 50000 }),
      SubscriptionNotFoundError
    );

    await assert.rejects(
      () => pauseSubscription('nonexistent-uuid'),
      SubscriptionNotFoundError
    );

    await assert.rejects(
      () => resumeSubscription('nonexistent-uuid'),
      SubscriptionNotFoundError
    );

    await assert.rejects(
      () => archiveSubscription('nonexistent-uuid'),
      SubscriptionNotFoundError
    );
  });

  it('14. Distinguishes omitted optional fields from explicitly cleared nullable fields during update', async () => {
    const created = await createSubscription({
      name: 'Optional Fields Plan',
      amountMinor: 25000,
      category: 'shopping',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-22',
      cancellationNotes: 'Keep this note when omitted',
      cancellationUrl: 'https://example.com/manage',
    });

    // Update only amount -> optional fields are omitted and must be preserved
    const afterOmittedUpdate = await updateSubscription(created.id, {
      amountMinor: 27500,
    });
    assert.equal(afterOmittedUpdate.cancellation_notes, 'Keep this note when omitted');
    assert.equal(afterOmittedUpdate.cancellation_url, 'https://example.com/manage');

    // Explicitly clear cancellationNotes with null and cancellationUrl with ''
    const afterExplicitClear = await updateSubscription(created.id, {
      cancellationNotes: null,
      cancellationUrl: '',
    });
    assert.equal(afterExplicitClear.cancellation_notes, null);
    assert.equal(afterExplicitClear.cancellationNotes, null);
    assert.equal(afterExplicitClear.cancellation_url, null);
    assert.equal(afterExplicitClear.cancellationUrl, null);
  });
});
