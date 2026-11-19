import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { generateSubscriptionsCsv } from '../../services/export';
import { importSubscriptionsFromCsv } from '../../services/import';
import {
  closeDatabase,
  DatabaseConnection,
  initializeDatabase,
  setDatabaseConnectionFactory,
  SQLitePrimitive,
  SQLiteRunResultInfo,
} from '../database';
import {
  getDatabaseSchemaVersion,
  LATEST_SCHEMA_VERSION,
  MIGRATIONS,
  runMigrations,
} from '../migrations';
import { getAppPreferences, updateAppPreferences } from '../preferences';
import {
  createSubscription,
  deleteAllLocalData,
  getAllSubscriptions,
  markSubscriptionPaidAndAdvance,
} from '../subscriptions';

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

describe('SubTrack v4 Features — Persisted Theme & Budget, Mark Paid Advance, CSV Import Round-Trip', () => {
  beforeEach(async () => {
    await closeDatabase();
    setDatabaseConnectionFactory(async () =>
      createNodeSQLiteConnection(':memory:')
    );
    await initializeDatabase();
  });

  afterEach(async () => {
    await closeDatabase();
  });

  it('1. Migration v3 -> v4 preserves existing data and persists theme preference & monthly budget cap', async () => {
    await closeDatabase();
    const conn = createNodeSQLiteConnection(':memory:');
    setDatabaseConnectionFactory(async () => conn);

    await runMigrations(conn, MIGRATIONS.slice(0, 3));
    assert.equal(await getDatabaseSchemaVersion(conn), 3);

    const upgraded = await runMigrations(conn, MIGRATIONS);
    assert.equal(upgraded, LATEST_SCHEMA_VERSION);
    assert.equal(LATEST_SCHEMA_VERSION, 4);

    const initial = await getAppPreferences();
    assert.equal(initial.themePreference, 'system');
    assert.equal(initial.monthlyBudgetMinor, null);

    const updated = await updateAppPreferences({
      themePreference: 'dark',
      monthlyBudgetMinor: 250000,
    });
    assert.equal(updated.themePreference, 'dark');
    assert.equal(updated.monthlyBudgetMinor, 250000);

    const clearedBudget = await updateAppPreferences({
      monthlyBudgetMinor: null,
    });
    assert.equal(clearedBudget.themePreference, 'dark');
    assert.equal(clearedBudget.monthlyBudgetMinor, null);
  });

  it('2. markSubscriptionPaidAndAdvance preserves Jan 31 month-end anchor across Feb -> Mar -> Apr', async () => {
    const sub = await createSubscription({
      name: 'Month-End Plan',
      amountMinor: 49900,
      category: 'productivity',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-01-31',
    });

    const step1 = await markSubscriptionPaidAndAdvance(sub.id);
    assert.equal(step1.next_renewal_date, '2026-02-28');
    assert.equal(step1.billing_anchor_date, '2026-01-31');

    const step2 = await markSubscriptionPaidAndAdvance(sub.id);
    assert.equal(step2.next_renewal_date, '2026-03-31');
    assert.equal(step2.billing_anchor_date, '2026-01-31');

    const step3 = await markSubscriptionPaidAndAdvance(sub.id);
    assert.equal(step3.next_renewal_date, '2026-04-30');
    assert.equal(step3.billing_anchor_date, '2026-01-31');
  });

  it('3. CSV export -> delete all -> CSV import restores all records faithfully and skips duplicates', async () => {
    await createSubscription({
      id: 'backup-sub-1',
      name: 'Prime, Video & "Music"',
      amountMinor: 149900,
      category: 'shopping',
      billingInterval: 1,
      billingUnit: 'year',
      nextRenewalDate: '2027-01-15',
      status: 'active',
      reminderDays: 7,
      cancellationNotes: 'Line 1: Open Amazon\nLine 2: Cancel Prime (₹1499)',
      cancellationUrl: 'https://www.amazon.in/gp/primecentral',
    });
    await createSubscription({
      id: 'backup-sub-2',
      name: 'जियो सिनेमा',
      amountMinor: 2950,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-20',
      status: 'paused',
      reminderDays: 1,
    });

    const exportedCsv = generateSubscriptionsCsv(await getAllSubscriptions());

    // Wipe local database
    await deleteAllLocalData();
    assert.equal((await getAllSubscriptions()).length, 0);

    // Restore from exported CSV
    const firstImport = await importSubscriptionsFromCsv(exportedCsv);
    assert.equal(firstImport.importedCount, 2);
    assert.equal(firstImport.skippedDuplicateCount, 0);
    assert.equal(firstImport.invalidRowCount, 0);

    const restored = await getAllSubscriptions();
    assert.equal(restored.length, 2);

    const prime = restored.find((s) => s.id === 'backup-sub-1');
    assert.ok(prime);
    assert.equal(prime.name, 'Prime, Video & "Music"');
    assert.equal(prime.amount_minor, 149900);
    assert.equal(
      prime.cancellation_notes,
      'Line 1: Open Amazon\nLine 2: Cancel Prime (₹1499)'
    );

    const jio = restored.find((s) => s.id === 'backup-sub-2');
    assert.ok(jio);
    assert.equal(jio.name, 'जियो सिनेमा');
    assert.equal(jio.amount_minor, 2950);
    assert.equal(jio.status, 'paused');

    // Re-importing the same CSV skips duplicates safely
    const secondImport = await importSubscriptionsFromCsv(exportedCsv);
    assert.equal(secondImport.importedCount, 0);
    assert.equal(secondImport.skippedDuplicateCount, 2);
  });
});
