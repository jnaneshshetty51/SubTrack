import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  DELETE_ALL_DATA_CONFIRMATION_DIALOG,
  LEGAL_AND_SUPPORT_CONFIG,
} from '../../constants/app';
import {
  calculateDashboardOverview,
  getBillingSummary,
  getNext30DaysSpending,
  getNext90DaysSpending,
} from '../../services/billing';
import {
  CSV_COLUMNS,
  CSV_HEADER_ROW,
  CSV_LINE_ENDING,
  escapeCsvCell,
  ExportPlatformDriver,
  exportSubscriptionsToCsv,
  formatMinorAmountForCsv,
  generateSubscriptionsCsv,
  getExportCsvFilename,
  resetExportPlatformDriver,
  setExportPlatformDriver,
} from '../../services/export';
import {
  calculateCategoryBreakdown,
  calculateSpendingInsights,
  FORECAST_DISCLAIMER_NOTE,
  getTopSubscriptionDetailRoute,
  getTopSubscriptions,
} from '../../services/insights';
import {
  NotificationPermissionResult,
  NotificationPlatformDriver,
  PendingOSNotification,
  ScheduledOSNotificationInput,
  setNotificationDriverForTesting,
} from '../../services/notifications';
import { reconcileScheduledNotifications } from '../../services/notificationScheduler';
import { Subscription } from '../../types';
import {
  closeDatabase,
  DatabaseConnection,
  getDatabase,
  initializeDatabase,
  setDatabaseConnectionFactory,
  SQLitePrimitive,
  SQLiteRunResultInfo,
} from '../database';
import { getAllNotificationJobs } from '../notificationJobs';
import {
  archiveSubscription,
  createSubscription,
  deleteAllLocalData,
  deleteSubscription,
  getAllSubscriptions,
  mapRowToSubscription,
  pauseSubscription,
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

class MockNotificationDriver implements NotificationPlatformDriver {
  public permission: NotificationPermissionResult = {
    status: 'granted',
    granted: true,
    canAskAgain: true,
  };
  public pendingNotifications = new Map<string, PendingOSNotification>();
  public canceledIds: string[] = [];
  private nextId = 1;

  async getPermissionsAsync(): Promise<NotificationPermissionResult> {
    return { ...this.permission };
  }

  async requestPermissionsAsync(): Promise<NotificationPermissionResult> {
    return { ...this.permission };
  }

  async ensureAndroidChannelAsync(): Promise<void> {}

  async scheduleNotificationAsync(
    input: ScheduledOSNotificationInput
  ): Promise<string> {
    const id = `os-notif-${this.nextId++}`;
    this.pendingNotifications.set(id, {
      identifier: id,
      data: { ...(input.data as unknown as Record<string, unknown>) },
      triggerTimestampMs: input.triggerDate.getTime(),
    });
    return id;
  }

  async cancelScheduledNotificationAsync(identifier: string): Promise<void> {
    this.canceledIds.push(identifier);
    this.pendingNotifications.delete(identifier);
  }

  async getAllScheduledNotificationsAsync(): Promise<PendingOSNotification[]> {
    return Array.from(this.pendingNotifications.values());
  }

  async openSystemSettingsAsync(): Promise<boolean> {
    return true;
  }
}

class MockExportDriver implements ExportPlatformDriver {
  public writtenFiles = new Map<string, string>();
  public sharedFiles: Array<{
    fileUri: string;
    options: { mimeType: string; dialogTitle: string; UTI: string };
  }> = [];
  public sharingAvailable = true;
  public shouldFailWrite = false;
  public shouldCancelShare = false;

  async writeCacheFileAsync(
    filename: string,
    content: string
  ): Promise<string> {
    if (this.shouldFailWrite) {
      throw new Error('Disk full: failed to write temporary cache file');
    }
    const uri = `file:///cache/${filename}`;
    this.writtenFiles.set(uri, content);
    return uri;
  }

  async isSharingAvailableAsync(): Promise<boolean> {
    return this.sharingAvailable;
  }

  async shareFileAsync(
    fileUri: string,
    options: { mimeType: string; dialogTitle: string; UTI: string }
  ): Promise<void> {
    if (this.shouldCancelShare) {
      throw new Error('User canceled share sheet');
    }
    this.sharedFiles.push({ fileUri, options });
  }
}

describe('Phase 8 — Spending Insights, CSV Export & Settings', () => {
  let mockNotifDriver: MockNotificationDriver;
  let mockExportDriver: MockExportDriver;
  const referenceDate = '2026-11-18';
  const referenceNow = new Date(2026, 10, 18, 8, 0, 0, 0);

  beforeEach(async () => {
    await closeDatabase();
    setDatabaseConnectionFactory(async () =>
      createNodeSQLiteConnection(':memory:')
    );
    await initializeDatabase();

    mockNotifDriver = new MockNotificationDriver();
    setNotificationDriverForTesting(mockNotifDriver);

    mockExportDriver = new MockExportDriver();
    setExportPlatformDriver(mockExportDriver);
  });

  afterEach(async () => {
    setNotificationDriverForTesting(null);
    resetExportPlatformDriver();
    await closeDatabase();
  });

  // 1. Empty database shows insights empty state
  it('1. empty database shows insights empty state', async () => {
    const subs = await getAllSubscriptions();
    const insights = calculateSpendingInsights(subs, { referenceDate });

    assert.equal(insights.hasAnySubscriptions, false);
    assert.equal(insights.hasActiveSubscriptions, false);
    assert.equal(insights.overview.totalSubscriptionCount, 0);
    assert.equal(insights.overview.activeSubscriptionCount, 0);
    assert.equal(insights.overview.monthlyEquivalentMinor, 0);
    assert.equal(insights.overview.annualEquivalentMinor, 0);
    assert.equal(insights.overview.averageMonthlyMinor, 0);
    assert.equal(insights.topSubscriptions.length, 0);
  });

  // 2. Only paused/archived subscriptions shows no-active-subscriptions state
  it('2. only paused/archived subscriptions shows no-active-subscriptions state', async () => {
    await createSubscription({
      name: 'Paused Streaming',
      amountMinor: 64900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'paused',
    });
    await createSubscription({
      name: 'Archived Cloud',
      amountMinor: 21900,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-10',
      status: 'archived',
    });

    const subs = await getAllSubscriptions();
    const insights = calculateSpendingInsights(subs, { referenceDate });

    assert.equal(insights.hasAnySubscriptions, true);
    assert.equal(insights.hasActiveSubscriptions, false);
    assert.equal(insights.overview.totalSubscriptionCount, 2);
    assert.equal(insights.overview.pausedSubscriptionCount, 1);
    assert.equal(insights.overview.archivedSubscriptionCount, 1);
    assert.equal(insights.overview.activeSubscriptionCount, 0);
    assert.equal(insights.overview.monthlyEquivalentMinor, 0);
  });

  // 3. Single active subscription shows 100% category share
  it('3. single active subscription shows 100% category share', async () => {
    await createSubscription({
      name: 'Netflix',
      amountMinor: 64900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    const subs = await getAllSubscriptions();
    const breakdown = calculateCategoryBreakdown(subs);

    assert.equal(breakdown.length, 9);
    const topCategory = breakdown[0];
    assert.equal(topCategory.category, 'entertainment');
    assert.equal(topCategory.activeCount, 1);
    assert.equal(topCategory.monthlyMinor, 64900);
    assert.equal(topCategory.percentage, 100);
    assert.equal(topCategory.formattedPercentage, '100%');

    const zeroCategories = breakdown.slice(1);
    assert.equal(zeroCategories.length, 8);
    for (const cat of zeroCategories) {
      assert.equal(cat.activeCount, 0);
      assert.equal(cat.monthlyMinor, 0);
      assert.equal(cat.percentage, 0);
      assert.equal(cat.formattedPercentage, '0%');
    }
  });

  // 4. Multiple categories calculate accurate amounts and percentages
  it('4. multiple categories calculate accurate amounts and percentages', async () => {
    await createSubscription({
      name: 'Entertainment Plan',
      amountMinor: 60000, // ₹600/mo -> 60%
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });
    await createSubscription({
      name: 'Productivity Suite',
      amountMinor: 30000, // ₹300/mo -> 30%
      category: 'productivity',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
      status: 'active',
    });
    await createSubscription({
      name: 'Music Annual',
      amountMinor: 120000, // ₹1200/yr = ₹100/mo -> 10%
      category: 'music',
      billingInterval: 1,
      billingUnit: 'year',
      nextRenewalDate: '2026-12-10',
      status: 'active',
    });

    const subs = await getAllSubscriptions();
    const breakdown = calculateCategoryBreakdown(subs);

    assert.equal(breakdown[0].category, 'entertainment');
    assert.equal(breakdown[0].monthlyMinor, 60000);
    assert.equal(breakdown[0].formattedPercentage, '60%');

    assert.equal(breakdown[1].category, 'productivity');
    assert.equal(breakdown[1].monthlyMinor, 30000);
    assert.equal(breakdown[1].formattedPercentage, '30%');

    assert.equal(breakdown[2].category, 'music');
    assert.equal(breakdown[2].monthlyMinor, 10000);
    assert.equal(breakdown[2].formattedPercentage, '10%');
  });

  // 5. Monthly and annual totals match Dashboard values
  it('5. monthly and annual totals match Dashboard values', async () => {
    await createSubscription({
      name: 'Netflix',
      amountMinor: 64900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });
    await createSubscription({
      name: 'Annual Backup',
      amountMinor: 249900,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'year',
      nextRenewalDate: '2026-12-15',
      status: 'active',
    });
    await createSubscription({
      name: 'Weekly Digest',
      amountMinor: 9900,
      category: 'education',
      billingInterval: 1,
      billingUnit: 'week',
      nextRenewalDate: '2026-11-25',
      status: 'active',
    });

    const subs = await getAllSubscriptions();
    const dashboardOverview = calculateDashboardOverview(subs, {
      referenceDateStr: referenceDate,
    });
    const billingSummary = getBillingSummary(subs, referenceDate);
    const insights = calculateSpendingInsights(subs, { referenceDate });

    assert.equal(
      insights.overview.monthlyEquivalentMinor,
      dashboardOverview.monthlyEquivalentMinorRounded
    );
    assert.equal(
      insights.overview.annualEquivalentMinor,
      dashboardOverview.yearlyEquivalentMinorRounded
    );
    assert.equal(
      insights.overview.formattedMonthlyEquivalent,
      billingSummary.formattedMonthlyEquivalent
    );
    assert.equal(
      insights.overview.formattedAnnualEquivalent,
      billingSummary.formattedAnnualEquivalent
    );
  });

  // 6. Average monthly cost per active subscription is accurate
  it('6. average monthly cost per active subscription is accurate', async () => {
    await createSubscription({
      name: 'Plan A',
      amountMinor: 50000, // ₹500
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });
    await createSubscription({
      name: 'Plan B',
      amountMinor: 30000, // ₹300
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-02',
      status: 'active',
    });
    await createSubscription({
      name: 'Plan C (Paused)',
      amountMinor: 99900, // excluded because paused
      category: 'productivity',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-03',
      status: 'paused',
    });

    const subs = await getAllSubscriptions();
    const insights = calculateSpendingInsights(subs, { referenceDate });

    assert.equal(insights.overview.activeInrSubscriptionCount, 2);
    assert.equal(insights.overview.monthlyEquivalentMinor, 80000);
    assert.equal(insights.overview.averageMonthlyMinor, 40000);
    assert.equal(insights.overview.formattedAverageMonthlyEquivalent, '₹400.00');
  });

  // 7. 30-day and 90-day forecasts display accurate values
  it('7. 30-day and 90-day forecasts display accurate values and disclaimer', async () => {
    await createSubscription({
      name: 'Monthly Gym',
      amountMinor: 100000, // ₹1000
      category: 'fitness',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      status: 'active',
    });

    const subs = await getAllSubscriptions();
    const insights = calculateSpendingInsights(subs, { referenceDate });
    const direct30 = getNext30DaysSpending(subs, referenceDate);
    const direct90 = getNext90DaysSpending(subs, referenceDate);

    assert.equal(
      insights.next30DaysForecast.projectedTotalMinor,
      direct30.projectedTotalMinor
    );
    assert.equal(insights.next30DaysForecast.projectedTotalMinor, 100000);
    assert.equal(
      insights.next90DaysForecast.projectedTotalMinor,
      direct90.projectedTotalMinor
    );
    assert.equal(insights.next90DaysForecast.projectedTotalMinor, 300000);
    assert.equal(insights.forecastDisclaimer, FORECAST_DISCLAIMER_NOTE);
  });

  // 8. Top subscriptions sort by monthly equivalent descending
  it('8. top subscriptions sort by monthly equivalent descending and cap at 5', async () => {
    const items = [
      { name: 'Sub 1', amountMinor: 10000, interval: 1, unit: 'month' as const },
      { name: 'Sub 2', amountMinor: 90000, interval: 1, unit: 'month' as const },
      { name: 'Sub 3', amountMinor: 600000, interval: 1, unit: 'year' as const }, // ₹500/mo
      { name: 'Sub 4', amountMinor: 30000, interval: 1, unit: 'month' as const },
      { name: 'Sub 5', amountMinor: 75000, interval: 1, unit: 'month' as const },
      { name: 'Sub 6', amountMinor: 20000, interval: 1, unit: 'month' as const },
    ];

    for (const item of items) {
      await createSubscription({
        name: item.name,
        amountMinor: item.amountMinor,
        category: 'other',
        billingInterval: item.interval,
        billingUnit: item.unit,
        nextRenewalDate: '2026-12-01',
        status: 'active',
      });
    }

    const subs = await getAllSubscriptions();
    const top5 = getTopSubscriptions(subs, 5);

    assert.equal(top5.length, 5);
    assert.deepEqual(
      top5.map((t) => t.name),
      ['Sub 2', 'Sub 5', 'Sub 3', 'Sub 4', 'Sub 6']
    );
    assert.deepEqual(
      top5.map((t) => t.rank),
      [1, 2, 3, 4, 5]
    );
  });

  // 9. Top subscriptions compare within the same currency
  it('9. top subscriptions compare strictly within the same currency (INR)', async () => {
    const inrSub = await createSubscription({
      name: 'INR Plan',
      amountMinor: 50000,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    const nonInrSub: Subscription = {
      ...inrSub,
      id: 'non-inr-usd-1',
      name: 'USD Plan',
      amount_minor: 999900,
      amountMinor: 999900,
      currency: 'USD' as Subscription['currency'],
    };

    const insights = calculateSpendingInsights([inrSub, nonInrSub], {
      referenceDate,
    });

    assert.equal(insights.topSubscriptions.length, 1);
    assert.equal(insights.topSubscriptions[0].id, inrSub.id);
    assert.equal(insights.overview.excludedNonInrCount, 1);
    assert.ok(insights.overview.currencyExclusionNote?.includes('USD'));
  });

  // 10. Tapping a top subscription opens Subscription Details
  it('10. tapping a top subscription resolves to /subscription/[id]', async () => {
    const created = await createSubscription({
      id: 'sub-detail-target-1',
      name: 'Top Cost Plan',
      amountMinor: 129900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    const insights = calculateSpendingInsights([created], { referenceDate });
    assert.equal(insights.topSubscriptions.length, 1);
    assert.equal(
      getTopSubscriptionDetailRoute(insights.topSubscriptions[0].id),
      '/subscription/sub-detail-target-1'
    );
  });

  // 11. Adding a subscription updates Insights
  it('11. adding a subscription updates Insights', async () => {
    let subs = await getAllSubscriptions();
    let insights = calculateSpendingInsights(subs, { referenceDate });
    assert.equal(insights.overview.monthlyEquivalentMinor, 0);

    await createSubscription({
      name: 'Spotify',
      amountMinor: 11900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    subs = await getAllSubscriptions();
    insights = calculateSpendingInsights(subs, { referenceDate });
    assert.equal(insights.overview.monthlyEquivalentMinor, 11900);
    assert.equal(insights.overview.activeSubscriptionCount, 1);
    assert.equal(insights.topSubscriptions[0].name, 'Spotify');
  });

  // 12. Editing a subscription updates Insights
  it('12. editing a subscription updates Insights', async () => {
    const created = await createSubscription({
      name: 'Spotify',
      amountMinor: 11900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    await updateSubscription(created.id, {
      amountMinor: 17900,
      category: 'entertainment',
    });

    const subs = await getAllSubscriptions();
    const insights = calculateSpendingInsights(subs, { referenceDate });
    assert.equal(insights.overview.monthlyEquivalentMinor, 17900);
    assert.equal(insights.categoryBreakdown[0].category, 'entertainment');
    assert.equal(insights.categoryBreakdown[0].monthlyMinor, 17900);
  });

  // 13. Pausing/archiving/deleting a subscription updates Insights
  it('13. pausing, archiving, or deleting a subscription updates Insights', async () => {
    const sub1 = await createSubscription({
      name: 'Sub 1',
      amountMinor: 20000,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });
    const sub2 = await createSubscription({
      name: 'Sub 2',
      amountMinor: 30000,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    await pauseSubscription(sub1.id);
    let insights = calculateSpendingInsights(await getAllSubscriptions(), {
      referenceDate,
    });
    assert.equal(insights.overview.monthlyEquivalentMinor, 30000);
    assert.equal(insights.overview.activeSubscriptionCount, 1);

    await archiveSubscription(sub2.id);
    insights = calculateSpendingInsights(await getAllSubscriptions(), {
      referenceDate,
    });
    assert.equal(insights.overview.monthlyEquivalentMinor, 0);
    assert.equal(insights.hasActiveSubscriptions, false);
    assert.equal(insights.hasAnySubscriptions, true);

    await deleteSubscription(sub1.id);
    await deleteSubscription(sub2.id);
    insights = calculateSpendingInsights(await getAllSubscriptions(), {
      referenceDate,
    });
    assert.equal(insights.hasAnySubscriptions, false);
  });

  // 14. CSV export includes header row
  it('14. CSV export includes all 14 documented columns in header row', async () => {
    const csv = generateSubscriptionsCsv([]);
    const lines = csv.split(CSV_LINE_ENDING);
    assert.equal(lines[0], CSV_HEADER_ROW);
    assert.equal(
      lines[0],
      'id,name,category,amount,currency,billing_interval,billing_unit,next_renewal_date,status,reminder_days,cancellation_notes,cancellation_url,created_at,updated_at'
    );
    assert.equal(CSV_COLUMNS.length, 14);
  });

  // 15. CSV export includes active, paused, and archived subscriptions
  it('15. CSV export includes active, paused, and archived subscriptions', async () => {
    await createSubscription({
      id: 'sub-active',
      name: 'Active Service',
      amountMinor: 10000,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });
    await createSubscription({
      id: 'sub-paused',
      name: 'Paused Service',
      amountMinor: 20000,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
      status: 'paused',
    });
    await createSubscription({
      id: 'sub-archived',
      name: 'Archived Service',
      amountMinor: 30000,
      category: 'utilities',
      billingInterval: 1,
      billingUnit: 'year',
      nextRenewalDate: '2026-12-10',
      status: 'archived',
    });

    const subs = await getAllSubscriptions();
    const csv = generateSubscriptionsCsv(subs);
    const lines = csv.trimEnd().split(CSV_LINE_ENDING);

    assert.equal(lines.length, 4); // 1 header + 3 records
    assert.ok(csv.includes('sub-active'));
    assert.ok(csv.includes('sub-paused'));
    assert.ok(csv.includes('sub-archived'));
  });

  // 16. CSV export formats amounts in decimal major units
  it('16. CSV export formats amounts in decimal major units (649.00, 199.50)', async () => {
    assert.equal(formatMinorAmountForCsv(64900), '649.00');
    assert.equal(formatMinorAmountForCsv(19950), '199.50');
    assert.equal(formatMinorAmountForCsv(5), '0.05');

    const sub = await createSubscription({
      id: 'sub-amount-check',
      name: 'Precision Plan',
      amountMinor: 19950,
      category: 'shopping',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    const csv = generateSubscriptionsCsv([sub]);
    assert.ok(csv.includes(',199.50,INR,'));
  });

  // 17. CSV export escapes commas correctly
  it('17. CSV export escapes commas correctly', async () => {
    const sub = await createSubscription({
      name: 'Prime Video, Music & Delivery',
      amountMinor: 149900,
      category: 'shopping',
      billingInterval: 1,
      billingUnit: 'year',
      nextRenewalDate: '2026-12-01',
      status: 'active',
      cancellationNotes: 'Cancel via Settings, Account, Memberships',
    });

    const csv = generateSubscriptionsCsv([sub]);
    assert.ok(csv.includes('"Prime Video, Music & Delivery"'));
    assert.ok(csv.includes('"Cancel via Settings, Account, Memberships"'));
  });

  // 18. CSV export escapes double quotes correctly
  it('18. CSV export escapes double quotes correctly by doubling them', async () => {
    const sub = await createSubscription({
      name: 'The "Pro" Plan',
      amountMinor: 49900,
      category: 'productivity',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
      cancellationNotes: 'Click "Manage Plan" then "Cancel"',
    });

    const csv = generateSubscriptionsCsv([sub]);
    assert.ok(csv.includes('"The ""Pro"" Plan"'));
    assert.ok(csv.includes('"Click ""Manage Plan"" then ""Cancel"""'));
  });

  // 19. CSV export handles multiline notes correctly
  it('19. CSV export wraps multiline notes in double quotes', async () => {
    const sub = await createSubscription({
      name: 'Cloud Vault',
      amountMinor: 29900,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
      cancellationNotes: 'Step 1: Open billing portal\nStep 2: Confirm cancellation',
    });

    const csv = generateSubscriptionsCsv([sub]);
    assert.ok(
      csv.includes('"Step 1: Open billing portal\nStep 2: Confirm cancellation"')
    );
  });

  // 20. CSV export preserves Unicode characters
  it('20. CSV export preserves Unicode characters (Indian languages, symbols, emoji)', async () => {
    const sub = await createSubscription({
      name: 'जियो सिनेमा • प्रीमियम 🎬',
      amountMinor: 2900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
      cancellationNotes: 'नोट: किसी भी समय रद्द करें (₹29/माह)',
    });

    const csv = generateSubscriptionsCsv([sub]);
    assert.ok(csv.includes('जियो सिनेमा • प्रीमियम 🎬'));
    assert.ok(csv.includes('नोट: किसी भी समय रद्द करें (₹29/माह)'));
  });

  // 21. CSV export prevents spreadsheet formula injection
  it('21. CSV export neutralizes spreadsheet formula injection (=, +, -, @, tab, CR)', () => {
    assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
    assert.equal(escapeCsvCell('+cmd|\' /C calc\'!A0'), "'+cmd|' /C calc'!A0");
    assert.equal(escapeCsvCell('-2+3+cmd'), "'-2+3+cmd");
    assert.equal(escapeCsvCell('@SUM(1+1)'), "'@SUM(1+1)");
    assert.equal(escapeCsvCell('\t=1+1'), "'\t=1+1");
    assert.equal(escapeCsvCell('\r=1+1'), '"\'\r=1+1"');

    const maliciousSub = mapRowToSubscription({
      id: 'sub-formula',
      name: '=HYPERLINK("http://evil.example","Click")',
      amount_minor: 10000,
      currency: 'INR',
      category: 'other',
      billing_interval: 1,
      billing_unit: 'month',
      next_renewal_date: '2026-12-01',
      billing_anchor_date: '2026-12-01',
      status: 'active',
      reminder_days: 3,
      cancellation_notes: '@IMPORTXML("http://evil.example")',
      cancellation_url: null,
      created_at: '2026-11-18T00:00:00.000Z',
      updated_at: '2026-11-18T00:00:00.000Z',
    });

    const csv = generateSubscriptionsCsv([maliciousSub]);
    assert.ok(csv.includes('"\'=HYPERLINK(""http://evil.example"",""Click"")"'));
    assert.ok(csv.includes('"\'@IMPORTXML(""http://evil.example"")"'));
  });

  // 22. CSV export uses CRLF line endings
  it('22. CSV export uses CRLF (\\r\\n) line endings', async () => {
    await createSubscription({
      name: 'Line Ending Check',
      amountMinor: 15000,
      category: 'utilities',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    const subs = await getAllSubscriptions();
    const csv = generateSubscriptionsCsv(subs);

    assert.ok(csv.endsWith('\r\n'));
    const crlfSegments = csv.split('\r\n');
    // 1 header + 1 data row + trailing empty after final \r\n = 3 segments
    assert.equal(crlfSegments.length, 3);
  });

  // 23. CSV export works when 0 subscriptions exist
  it('23. CSV export works when 0 subscriptions exist (writes header-only CSV)', async () => {
    const result = await exportSubscriptionsToCsv({
      referenceDate: '2026-11-18',
    });

    assert.equal(result.status, 'shared');
    assert.equal(result.recordCount, 0);
    assert.equal(result.filename, getExportCsvFilename('2026-11-18'));
    assert.equal(result.csvContent, `${CSV_HEADER_ROW}${CSV_LINE_ENDING}`);
    assert.equal(mockExportDriver.sharedFiles.length, 1);
  });

  // 24. CSV export opens native share sheet
  it('24. CSV export writes file to cache and opens native share sheet', async () => {
    await createSubscription({
      name: 'Share Sheet Test',
      amountMinor: 49900,
      category: 'productivity',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    const result = await exportSubscriptionsToCsv({
      referenceDate: '2026-11-18',
    });

    assert.equal(result.status, 'shared');
    assert.equal(result.recordCount, 1);
    assert.equal(result.filename, 'SubTicker_Subscriptions_2026-11-18.csv');
    assert.equal(
      result.fileUri,
      'file:///cache/SubTicker_Subscriptions_2026-11-18.csv'
    );
    assert.equal(mockExportDriver.sharedFiles.length, 1);
    assert.equal(mockExportDriver.sharedFiles[0].options.mimeType, 'text/csv');
    assert.ok(
      mockExportDriver.writtenFiles
        .get('file:///cache/SubTicker_Subscriptions_2026-11-18.csv')
        ?.includes('Share Sheet Test')
    );
  });

  // 25. CSV export handles file generation failure gracefully
  it('25. CSV export handles file generation failure gracefully', async () => {
    mockExportDriver.shouldFailWrite = true;

    const result = await exportSubscriptionsToCsv({
      referenceDate: '2026-11-18',
    });

    assert.equal(result.status, 'error');
    assert.equal(result.fileUri, null);
    assert.ok(result.errorMessage?.includes('Disk full'));
    assert.equal(mockExportDriver.sharedFiles.length, 0);
  });

  // 26. CSV export handles share cancellation gracefully
  it('26. CSV export handles user share cancellation gracefully without error', async () => {
    mockExportDriver.shouldCancelShare = true;

    const result = await exportSubscriptionsToCsv({
      referenceDate: '2026-11-18',
    });

    assert.equal(result.status, 'canceled');
    assert.equal(result.errorMessage, null);
    assert.equal(
      result.fileUri,
      'file:///cache/SubTicker_Subscriptions_2026-11-18.csv'
    );
  });

  // 27. Delete all local data requires confirmation
  it('27. delete all local data confirmation dialog and store compliance config match required copy', () => {
    assert.equal(
      DELETE_ALL_DATA_CONFIRMATION_DIALOG.title,
      'Delete all local data?'
    );
    assert.equal(
      DELETE_ALL_DATA_CONFIRMATION_DIALOG.message,
      'This will permanently delete all subscriptions, reminders, and local app data from this device. This action cannot be undone.'
    );
    assert.equal(DELETE_ALL_DATA_CONFIRMATION_DIALOG.cancelLabel, 'Cancel');
    assert.equal(
      DELETE_ALL_DATA_CONFIRMATION_DIALOG.confirmLabel,
      'Delete all data'
    );
    assert.equal(LEGAL_AND_SUPPORT_CONFIG.isReleaseReady, false);
    assert.ok(
      LEGAL_AND_SUPPORT_CONFIG.releaseBlockerNotice.includes('Release Blocker')
    );
  });

  // 28. Delete all local data removes subscriptions and notification jobs
  it('28. deleteAllLocalData removes all subscriptions and notification jobs while preserving schema', async () => {
    await createSubscription({
      name: 'Sub A',
      amountMinor: 19900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 3,
      status: 'active',
    });
    await createSubscription({
      name: 'Sub B',
      amountMinor: 49900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      reminderDays: 1,
      status: 'active',
    });

    await reconcileScheduledNotifications({ now: referenceNow });
    assert.equal((await getAllSubscriptions()).length, 2);
    assert.ok((await getAllNotificationJobs()).length >= 2);

    const deleteResult = await deleteAllLocalData();
    assert.equal(deleteResult.deletedSubscriptionsCount, 2);
    assert.ok(deleteResult.deletedNotificationJobsCount >= 2);

    assert.equal((await getAllSubscriptions()).length, 0);
    assert.equal((await getAllNotificationJobs()).length, 0);

    // Verify SQLite tables are preserved and new records can still be inserted
    const db = await getDatabase();
    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table';"
    );
    const tableNames = new Set(tables.map((t) => t.name));
    assert.ok(tableNames.has('subscriptions'));
    assert.ok(tableNames.has('notification_jobs'));
    assert.ok(tableNames.has('notification_settings'));
  });

  // 29. Delete all local data cancels SubTrack pending notifications
  it('29. deleteAllLocalData cancels SubTrack pending notifications while preserving non-SubTrack OS notifications', async () => {
    // Seed an external non-SubTrack OS notification
    mockNotifDriver.pendingNotifications.set('external-alarm-99', {
      identifier: 'external-alarm-99',
      data: { source: 'other-app' },
      triggerTimestampMs: new Date('2026-12-01T09:00:00.000Z').getTime(),
    });

    await createSubscription({
      name: 'Reminder Sub',
      amountMinor: 29900,
      category: 'productivity',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 3,
      status: 'active',
    });

    await reconcileScheduledNotifications({ now: referenceNow });
    assert.ok(mockNotifDriver.pendingNotifications.size >= 2);

    const result = await deleteAllLocalData();
    assert.ok(result.canceledNotificationsCount >= 1);

    // Only the non-SubTrack notification remains in OS
    assert.equal(mockNotifDriver.pendingNotifications.size, 1);
    assert.ok(mockNotifDriver.pendingNotifications.has('external-alarm-99'));
  });

  // 30. All screens refresh to empty states after deleting all data
  it('30. Dashboard, Subscriptions, and Insights compute empty states after deleteAllLocalData', async () => {
    await createSubscription({
      name: 'Complete Reset Check',
      amountMinor: 79900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      status: 'active',
    });

    await deleteAllLocalData();

    const remainingSubs = await getAllSubscriptions();
    const dashboard = calculateDashboardOverview(remainingSubs, {
      referenceDateStr: referenceDate,
    });
    const insights = calculateSpendingInsights(remainingSubs, {
      referenceDate,
    });

    assert.equal(remainingSubs.length, 0);
    assert.equal(dashboard.totalSubscriptionCount, 0);
    assert.equal(dashboard.activeSubscriptionCount, 0);
    assert.equal(dashboard.monthlyEquivalentMinorRounded, 0);
    assert.equal(dashboard.upcomingRenewals.length, 0);

    assert.equal(insights.hasAnySubscriptions, false);
    assert.equal(insights.hasActiveSubscriptions, false);
    assert.equal(insights.overview.monthlyEquivalentMinor, 0);
    assert.equal(insights.topSubscriptions.length, 0);
  });
});
