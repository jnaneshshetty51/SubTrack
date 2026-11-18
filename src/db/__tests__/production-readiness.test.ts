import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  calculateDashboardOverview,
  getBillingSummary,
  getRenewalOccurrences,
} from '../../services/billing';
import {
  ExportPlatformDriver,
  exportSubscriptionsToCsv,
  generateSubscriptionsCsv,
  resetExportPlatformDriver,
  setExportPlatformDriver,
} from '../../services/export';
import { calculateSpendingInsights } from '../../services/insights';
import {
  NotificationPermissionResult,
  NotificationPlatformDriver,
  PendingOSNotification,
  resolveNotificationTapTarget,
  ScheduledOSNotificationInput,
  setNotificationDriverForTesting,
} from '../../services/notifications';
import {
  calculateDesiredReminders,
  MAX_PENDING_NOTIFICATIONS,
  reconcileScheduledNotifications,
} from '../../services/notificationScheduler';
import {
  queryAndSortSubscriptions,
  validateSafeCancellationUrl,
} from '../../services/subscriptionManagement';
import { Subscription } from '../../types';
import { calculateSpendingSummary } from '../../utils/formatters';
import {
  closeDatabase,
  DATABASE_CONFIG,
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
  runMigrations,
} from '../migrations';
import {
  getAllNotificationJobs,
  getNotificationSettings,
  updateNotificationSettings,
} from '../notificationJobs';
import {
  archiveSubscription,
  createSubscription,
  deleteAllLocalData,
  deleteSubscription,
  getAllSubscriptions,
  getSubscriptionById,
  mapRowToSubscription,
  pauseSubscription,
  restoreSubscription,
  resumeSubscription,
  updateSubscription,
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

class AuditMockNotificationDriver implements NotificationPlatformDriver {
  public permission: NotificationPermissionResult = {
    status: 'granted',
    granted: true,
    canAskAgain: true,
  };
  public pending = new Map<string, PendingOSNotification>();
  private seq = 1;

  async ensureAndroidChannelAsync(): Promise<void> {}
  async getPermissionsAsync(): Promise<NotificationPermissionResult> {
    return { ...this.permission };
  }
  async requestPermissionsAsync(): Promise<NotificationPermissionResult> {
    return { ...this.permission };
  }
  async scheduleNotificationAsync(
    input: ScheduledOSNotificationInput
  ): Promise<string> {
    const id = `audit-notif-${this.seq++}`;
    this.pending.set(id, {
      identifier: id,
      data: { ...(input.data as unknown as Record<string, unknown>) },
      triggerTimestampMs: input.triggerDate.getTime(),
    });
    return id;
  }
  async cancelScheduledNotificationAsync(identifier: string): Promise<void> {
    this.pending.delete(identifier);
  }
  async getAllScheduledNotificationsAsync(): Promise<PendingOSNotification[]> {
    return Array.from(this.pending.values());
  }
  async openSystemSettingsAsync(): Promise<boolean> {
    return true;
  }
}

class AuditMockExportDriver implements ExportPlatformDriver {
  public writtenUris: string[] = [];
  public deletedUris: string[] = [];
  public sharedUris: string[] = [];

  async writeCacheFileAsync(filename: string): Promise<string> {
    const uri = `file:///cache/${filename}`;
    this.writtenUris.push(uri);
    return uri;
  }
  async isSharingAvailableAsync(): Promise<boolean> {
    return true;
  }
  async shareFileAsync(fileUri: string): Promise<void> {
    this.sharedUris.push(fileUri);
  }
  async deleteCacheFileAsync(fileUri: string): Promise<void> {
    this.deletedUris.push(fileUri);
  }
}

describe('SubTrack Phase 9 — Production Readiness, End-to-End Journeys, Security & Performance Audit', () => {
  let notifDriver: AuditMockNotificationDriver;
  let exportDriver: AuditMockExportDriver;
  const refDate = '2026-11-18';
  const refNow = new Date(2026, 10, 18, 8, 0, 0, 0);

  beforeEach(async () => {
    await closeDatabase();
    setDatabaseConnectionFactory(async () =>
      createNodeSQLiteConnection(':memory:')
    );
    await initializeDatabase();

    notifDriver = new AuditMockNotificationDriver();
    setNotificationDriverForTesting(notifDriver);

    exportDriver = new AuditMockExportDriver();
    setExportPlatformDriver(exportDriver);
  });

  afterEach(async () => {
    setNotificationDriverForTesting(null);
    resetExportPlatformDriver();
    await closeDatabase();
  });

  it('1. First launch journey: initializes schema v3 cleanly with 0 fake subscriptions and default settings', async () => {
    const db = await getDatabase();
    const version = await getDatabaseSchemaVersion(db);
    assert.equal(version, LATEST_SCHEMA_VERSION);
    assert.equal(DATABASE_CONFIG.schemaVersion, LATEST_SCHEMA_VERSION);

    const subs = await getAllSubscriptions();
    assert.equal(subs.length, 0);

    const dashboard = calculateDashboardOverview(subs, {
      referenceDateStr: refDate,
    });
    assert.equal(dashboard.activeSubscriptionCount, 0);
    assert.equal(dashboard.monthlyEquivalentMinorRounded, 0);
    assert.equal(dashboard.yearlyEquivalentMinorRounded, 0);

    const settings = await getNotificationSettings();
    assert.equal(settings.remindersEnabled, true);
    assert.equal(settings.defaultReminderDays, 3);
    assert.equal(settings.permissionPrompted, false);
  });

  it('2. Complete user journey: Create -> Persist across restart -> Edit -> Manage -> Reconcile -> Export -> Delete All Data', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'subtrack-e2e-'));
    const dbFile = path.join(tempDir, 'subtrack-e2e.db');

    try {
      await closeDatabase();
      setDatabaseConnectionFactory(async () =>
        createNodeSQLiteConnection(dbFile)
      );
      await initializeDatabase();

      // Create Netflix (₹649/mo), Spotify (₹119/mo), Yearly (₹1200/yr = ₹100/mo), Quarterly (₹900/3mo = ₹300/mo), Custom (₹200 every 2 months = ₹100/mo)
      const netflix = await createSubscription({
        name: 'Netflix',
        amountMinor: 64900,
        category: 'entertainment',
        billingInterval: 1,
        billingUnit: 'month',
        nextRenewalDate: '2026-11-25',
        reminderDays: 3,
        cancellationNotes: 'Account > Cancel Membership',
        cancellationUrl: 'https://www.netflix.com/youraccount',
      });
      const spotify = await createSubscription({
        name: 'Spotify',
        amountMinor: 11900,
        category: 'music',
        billingInterval: 1,
        billingUnit: 'month',
        nextRenewalDate: '2026-11-28',
        reminderDays: 1,
      });
      const yearlySub = await createSubscription({
        name: 'iCloud+ Annual',
        amountMinor: 120000,
        category: 'cloud_storage',
        billingInterval: 1,
        billingUnit: 'year',
        nextRenewalDate: '2026-12-10',
        reminderDays: 7,
      });
      const quarterlySub = await createSubscription({
        name: 'Fitness Pro Quarterly',
        amountMinor: 90000,
        category: 'fitness',
        billingInterval: 3,
        billingUnit: 'month',
        nextRenewalDate: '2026-12-05',
        reminderDays: 3,
      });
      const customSub = await createSubscription({
        name: 'Domain Renewal Custom',
        amountMinor: 20000,
        category: 'utilities',
        billingInterval: 2,
        billingUnit: 'month',
        nextRenewalDate: '2026-12-15',
        reminderDays: 0,
      });

      // Simulate app restart: close and reopen SQLite file
      await closeDatabase();
      setDatabaseConnectionFactory(async () =>
        createNodeSQLiteConnection(dbFile)
      );
      await initializeDatabase();

      let allSubs = await getAllSubscriptions();
      assert.equal(allSubs.length, 5);

      // Verify Dashboard & Insights match: 649 + 119 + 100 + 300 + 100 = ₹1,268.00/mo (126800 paise)
      let dashboard = calculateDashboardOverview(allSubs, {
        referenceDateStr: refDate,
      });
      let insights = calculateSpendingInsights(allSubs, {
        referenceDate: refDate,
      });
      assert.equal(dashboard.monthlyEquivalentMinorRounded, 126800);
      assert.equal(insights.overview.monthlyEquivalentMinor, 126800);
      assert.equal(dashboard.yearlyEquivalentMinorRounded, 126800 * 12);
      assert.equal(insights.overview.annualEquivalentMinor, 126800 * 12);

      // Reconcile notifications
      let recon = await reconcileScheduledNotifications({ now: refNow });
      assert.ok(recon.activeJobCount >= 5);
      assert.equal(
        notifDriver.pending.size,
        (await getAllNotificationJobs()).length
      );

      // Edit Netflix: ₹649 -> ₹799 (+₹150/mo)
      await updateSubscription(netflix.id, {
        name: 'Netflix Ultra HD',
        amountMinor: 79900,
        nextRenewalDate: '2026-11-26',
        reminderDays: 1,
      });

      allSubs = await getAllSubscriptions();
      insights = calculateSpendingInsights(allSubs, { referenceDate: refDate });
      assert.equal(insights.overview.monthlyEquivalentMinor, 141800);

      // Pause Spotify (-₹119/mo) & Archive Custom (-₹100/mo)
      await pauseSubscription(spotify.id);
      await archiveSubscription(customSub.id);
      recon = await reconcileScheduledNotifications({ now: refNow });

      allSubs = await getAllSubscriptions();
      insights = calculateSpendingInsights(allSubs, { referenceDate: refDate });
      assert.equal(insights.overview.activeSubscriptionCount, 3);
      assert.equal(insights.overview.monthlyEquivalentMinor, 119900);

      // Restore Custom and Resume Spotify
      await restoreSubscription(customSub.id, 'paused');
      await resumeSubscription(spotify.id);
      await deleteSubscription(yearlySub.id);

      // Export CSV and verify temporary cache file cleanup
      const exportRes = await exportSubscriptionsToCsv({
        referenceDate: refDate,
      });
      assert.equal(exportRes.status, 'shared');
      assert.equal(exportRes.recordCount, 4);
      assert.equal(exportDriver.writtenUris.length, 1);
      assert.equal(exportDriver.sharedUris.length, 1);
      assert.equal(exportDriver.deletedUris.length, 1);
      assert.equal(exportDriver.deletedUris[0], exportDriver.writtenUris[0]);

      // Delete all local data
      const resetRes = await deleteAllLocalData();
      assert.equal(resetRes.deletedSubscriptionsCount, 4);
      assert.equal(notifDriver.pending.size, 0);
      assert.equal((await getAllSubscriptions()).length, 0);
      assert.equal((await getAllNotificationJobs()).length, 0);
      assert.ok(quarterlySub.id.length > 0);
    } finally {
      await closeDatabase();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('3. SQLite migration upgrade audit: upgrades populated v1 schema -> v2 -> v3 without losing data', async () => {
    await closeDatabase();
    const rawConn = createNodeSQLiteConnection(':memory:');
    setDatabaseConnectionFactory(async () => rawConn);

    // Run only Migration v1
    await runMigrations(rawConn, [MIGRATIONS[0]]);
    assert.equal(await getDatabaseSchemaVersion(rawConn), 1);

    // Insert a v1 subscription (without billing_anchor_date)
    await rawConn.runAsync(
      `INSERT INTO subscriptions (
        id, name, amount_minor, currency, category, billing_interval, billing_unit,
        next_renewal_date, status, reminder_days, cancellation_notes, cancellation_url,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        'legacy-v1-sub',
        'Legacy V1 Plan',
        49900,
        'INR',
        'entertainment',
        1,
        'month',
        '2026-01-31',
        'active',
        3,
        'Keep me safe during migration',
        'https://example.com/cancel',
        '2026-01-01T00:00:00.000Z',
        '2026-01-01T00:00:00.000Z',
      ]
    );

    // Upgrade to LATEST_SCHEMA_VERSION (v3)
    const finalVersion = await runMigrations(rawConn, MIGRATIONS);
    assert.equal(finalVersion, LATEST_SCHEMA_VERSION);

    const upgradedSub = await getSubscriptionById('legacy-v1-sub');
    assert.ok(upgradedSub);
    assert.equal(upgradedSub.name, 'Legacy V1 Plan');
    assert.equal(upgradedSub.amount_minor, 49900);
    assert.equal(upgradedSub.billing_anchor_date, '2026-01-31');
    assert.equal(
      upgradedSub.cancellation_notes,
      'Keep me safe during migration'
    );

    // Verify Jan 31 anchor recurrence works on the migrated record
    const occurrences = getRenewalOccurrences(
      upgradedSub,
      '2026-01-31',
      '2026-04-30'
    );
    assert.deepEqual(occurrences, [
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
  });

  it('4. Billing de-duplication & security audit: SQL injection resistance, safe URL validation, and zero billing drift', async () => {
    // SQL injection payload in subscription name & notes is safely stored as literal text
    const sqliPayload = "Netflix'); DROP TABLE subscriptions; --";
    const created = await createSubscription({
      name: sqliPayload,
      amountMinor: 19900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'week',
      nextRenewalDate: '2026-12-01',
      cancellationNotes: "' OR 1=1; DELETE FROM subscriptions; --",
    });

    const fetched = await getSubscriptionById(created.id);
    assert.ok(fetched);
    assert.equal(fetched.name, sqliPayload);

    // Verify formatters.ts calculateSpendingSummary and billing.ts getBillingSummary match 100%
    const summaryFromFormatter = calculateSpendingSummary([fetched]);
    const summaryFromBilling = getBillingSummary([fetched], refDate);
    assert.equal(
      summaryFromFormatter.monthlyTotalMinor,
      summaryFromBilling.monthlyEquivalentMinor
    );
    assert.equal(
      summaryFromFormatter.annualProjectedMinor,
      summaryFromBilling.annualEquivalentMinor
    );

    // Verify unsafe URL schemes and credential-spoofing URLs are rejected
    assert.equal(
      validateSafeCancellationUrl('javascript:alert(1)').isValid,
      false
    );
    assert.equal(
      validateSafeCancellationUrl('data:text/html,<script>alert(1)</script>')
        .isValid,
      false
    );
    assert.equal(
      validateSafeCancellationUrl('file:///etc/passwd').isValid,
      false
    );
    assert.equal(
      validateSafeCancellationUrl('https://netflix.com@evil.example/cancel')
        .isValid,
      false
    );
    assert.equal(
      validateSafeCancellationUrl('https://user:pass@example.com/cancel')
        .isValid,
      false
    );
    assert.equal(
      validateSafeCancellationUrl('https://www.netflix.com/cancel').isValid,
      true
    );

    // Verify notification tap target resolution for existing vs deleted subscription
    const validTarget = await resolveNotificationTapTarget({
      subscriptionId: created.id,
    });
    assert.equal(validTarget.shouldNavigate, true);
    assert.equal(validTarget.targetRoute, `/subscription/${created.id}`);

    const deletedTarget = await resolveNotificationTapTarget({
      subscriptionId: 'deleted-nonexistent-id',
    });
    assert.equal(deletedTarget.shouldNavigate, true);
    assert.equal(deletedTarget.targetRoute, '/(tabs)/subscriptions');

    await updateNotificationSettings({ remindersEnabled: false });
    const disabledSettings = await getNotificationSettings();
    assert.equal(disabledSettings.remindersEnabled, false);
  });

  it('5. Performance audit: benchmarks 0, 1, 10, 100, and 1,000 subscriptions across Billing, Insights, Search/Sort, Notifications, and CSV Export', () => {
    const scales = [0, 1, 10, 100, 1000];
    const categories = [
      'entertainment',
      'music',
      'productivity',
      'cloud_storage',
      'education',
      'fitness',
      'shopping',
      'utilities',
      'other',
    ] as const;
    const units = ['week', 'month', 'year'] as const;
    const statuses = ['active', 'active', 'active', 'paused', 'archived'] as const;

    for (const count of scales) {
      const dataset: Subscription[] = [];
      for (let i = 0; i < count; i++) {
        const day = String((i % 28) + 1).padStart(2, '0');
        const dateStr = `2026-12-${day}`;
        dataset.push(
          mapRowToSubscription({
            id: `perf-sub-${i}`,
            name: `Service Plan ${i} (${categories[i % categories.length]})`,
            amount_minor: ((i % 20) + 1) * 9900,
            currency: 'INR',
            category: categories[i % categories.length],
            billing_interval: (i % 3) + 1,
            billing_unit: units[i % units.length],
            next_renewal_date: dateStr,
            billing_anchor_date: dateStr,
            status: statuses[i % statuses.length],
            reminder_days: (i % 4 === 0 ? 0 : i % 4 === 1 ? 1 : i % 4 === 2 ? 3 : 7),
            cancellation_notes: `Notes for subscription ${i}`,
            cancellation_url: 'https://example.com/cancel',
            created_at: '2026-11-18T00:00:00.000Z',
            updated_at: '2026-11-18T00:00:00.000Z',
          })
        );
      }

      const startMs = performance.now();

      const billing = getBillingSummary(dataset, refDate);
      const insights = calculateSpendingInsights(dataset, {
        referenceDate: refDate,
      });
      const query = queryAndSortSubscriptions(dataset, {
        searchQuery: 'Service',
        status: 'active',
        sortBy: 'price_desc',
      });
      const reminders = calculateDesiredReminders(
        dataset,
        {
          remindersEnabled: true,
          defaultReminderDays: 3,
          notificationHour: 9,
          notificationMinute: 0,
        },
        { now: refNow }
      );
      const csv = generateSubscriptionsCsv(dataset);

      const elapsedMs = performance.now() - startMs;

      assert.equal(billing.totalSubscriptionCount, count);
      assert.equal(insights.overview.totalSubscriptionCount, count);
      assert.ok(query.items.length <= count);
      assert.ok(reminders.length <= MAX_PENDING_NOTIFICATIONS);
      assert.ok(csv.length >= 100);
      assert.ok(
        elapsedMs < 1500,
        `Scale ${count} took ${elapsedMs.toFixed(2)}ms (expected < 1500ms)`
      );
    }
  });
});
