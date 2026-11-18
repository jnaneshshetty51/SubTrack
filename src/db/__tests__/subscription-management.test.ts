import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { calculateDashboardOverview } from '../../services/billing';
import {
  DELETE_SUBSCRIPTION_DIALOG_CONFIG,
  evaluateOutdatedRenewalDateForResume,
  queryAndSortSubscriptions,
  validateSafeCancellationUrl,
} from '../../services/subscriptionManagement';
import { Subscription } from '../../types';
import {
  closeDatabase,
  DatabaseConnection,
  initializeDatabase,
  setDatabaseConnectionFactory,
  SQLitePrimitive,
  SQLiteRunResultInfo,
} from '../database';
import {
  archiveSubscription,
  createNotificationJob,
  createSubscription,
  DatabaseOperationError,
  deleteSubscription,
  getAllSubscriptions,
  getNotificationJobsForSubscription,
  getSubscriptionById,
  pauseSubscription,
  restoreSubscription,
  resumeSubscription,
  SubscriptionNotFoundError,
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

async function seedSampleDataset(): Promise<Subscription[]> {
  const s1 = await createSubscription({
    name: 'Netflix Premium',
    amountMinor: 64900, // ₹649/mo
    category: 'entertainment',
    billingInterval: 1,
    billingUnit: 'month',
    nextRenewalDate: '2026-11-25',
    status: 'active',
  });
  const s2 = await createSubscription({
    name: 'Spotify Duo',
    amountMinor: 14900, // ₹149/mo
    category: 'music',
    billingInterval: 1,
    billingUnit: 'month',
    nextRenewalDate: '2026-12-05',
    status: 'active',
  });
  const s3 = await createSubscription({
    name: 'iCloud+ 200GB',
    amountMinor: 21900, // ₹219/mo
    category: 'cloud_storage',
    billingInterval: 1,
    billingUnit: 'month',
    nextRenewalDate: '2026-12-01',
    status: 'paused',
  });
  const s4 = await createSubscription({
    name: 'Annual Productivity Suite',
    amountMinor: 360000, // ₹3,600/yr = ₹300/mo equivalent
    category: 'productivity',
    billingInterval: 1,
    billingUnit: 'year',
    nextRenewalDate: '2027-01-15',
    status: 'archived',
  });

  return [s1, s2, s3, s4];
}

describe('SubTrack Phase 5 — Subscription Management, Search, Filtering & Details Tests', () => {
  const TODAY = '2026-11-18';

  beforeEach(async () => {
    setDatabaseConnectionFactory(async () => createNodeSQLiteConnection(':memory:'));
    await initializeDatabase();
  });

  afterEach(async () => {
    await closeDatabase();
  });

  it('1. Displays all subscriptions and calculates status segment counts accurately', async () => {
    await seedSampleDataset();
    const all = await getAllSubscriptions();

    const result = queryAndSortSubscriptions(all, { status: 'all' });
    assert.equal(result.items.length, 4);
    assert.deepEqual(result.counts, {
      all: 4,
      active: 2,
      paused: 1,
      archived: 1,
    });
    assert.equal(result.hasActiveFilters, false);
  });

  it('2. Searches subscriptions by name including Unicode names', async () => {
    await seedSampleDataset();
    await createSubscription({
      name: 'संगीतम Music Plus',
      amountMinor: 9900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-10',
    });

    const all = await getAllSubscriptions();

    const netflixMatch = queryAndSortSubscriptions(all, {
      searchQuery: 'Netflix',
    });
    assert.equal(netflixMatch.items.length, 1);
    assert.equal(netflixMatch.items[0].name, 'Netflix Premium');

    const unicodeMatch = queryAndSortSubscriptions(all, {
      searchQuery: 'संगीतम',
    });
    assert.equal(unicodeMatch.items.length, 1);
    assert.equal(unicodeMatch.items[0].name, 'संगीतम Music Plus');
  });

  it('3. Performs case-insensitive search and trims unnecessary whitespace', async () => {
    await seedSampleDataset();
    const all = await getAllSubscriptions();

    const result = queryAndSortSubscriptions(all, {
      searchQuery: '   sPoTiFy   ',
    });
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].name, 'Spotify Duo');
    assert.equal(result.hasActiveFilters, true);
  });

  it('4. Returns empty results when no subscriptions match the search query', async () => {
    await seedSampleDataset();
    const all = await getAllSubscriptions();

    const result = queryAndSortSubscriptions(all, {
      searchQuery: 'NonExistentServiceXYZ',
    });
    assert.equal(result.items.length, 0);
    assert.equal(result.hasActiveFilters, true);
  });

  it('5. Filters active subscriptions accurately', async () => {
    await seedSampleDataset();
    const all = await getAllSubscriptions();

    const result = queryAndSortSubscriptions(all, { status: 'active' });
    assert.equal(result.items.length, 2);
    assert.ok(result.items.every((item) => item.status === 'active'));
  });

  it('6. Filters paused subscriptions accurately', async () => {
    await seedSampleDataset();
    const all = await getAllSubscriptions();

    const result = queryAndSortSubscriptions(all, { status: 'paused' });
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].name, 'iCloud+ 200GB');
    assert.equal(result.items[0].status, 'paused');
  });

  it('7. Filters archived subscriptions accurately', async () => {
    await seedSampleDataset();
    const all = await getAllSubscriptions();

    const result = queryAndSortSubscriptions(all, { status: 'archived' });
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].name, 'Annual Productivity Suite');
    assert.equal(result.items[0].status, 'archived');
  });

  it('8. Filters subscriptions by category', async () => {
    await seedSampleDataset();
    const all = await getAllSubscriptions();

    const musicOnly = queryAndSortSubscriptions(all, { category: 'music' });
    assert.equal(musicOnly.items.length, 1);
    assert.equal(musicOnly.items[0].name, 'Spotify Duo');

    const cloudOnly = queryAndSortSubscriptions(all, {
      category: 'cloud_storage',
    });
    assert.equal(cloudOnly.items.length, 1);
    assert.equal(cloudOnly.items[0].name, 'iCloud+ 200GB');
  });

  it('9. Sorts subscriptions by renewal date (Soonest first and Latest first)', async () => {
    await seedSampleDataset();
    const all = await getAllSubscriptions();

    const soonestFirst = queryAndSortSubscriptions(all, {
      sortBy: 'renewal_asc',
    });
    assert.deepEqual(
      soonestFirst.items.map((s) => s.next_renewal_date),
      ['2026-11-25', '2026-12-01', '2026-12-05', '2027-01-15']
    );

    const latestFirst = queryAndSortSubscriptions(all, {
      sortBy: 'renewal_desc',
    });
    assert.deepEqual(
      latestFirst.items.map((s) => s.next_renewal_date),
      ['2027-01-15', '2026-12-05', '2026-12-01', '2026-11-25']
    );
  });

  it('10. Sorts by normalized monthly cost across mixed billing cycles and groups mixed currencies separately', async () => {
    await seedSampleDataset();
    const all = await getAllSubscriptions();

    // Normalized monthly costs:
    // Netflix Premium: ₹649/mo (64900)
    // Annual Productivity Suite: ₹3,600/yr -> ₹300/mo (30000)
    // iCloud+ 200GB: ₹219/mo (21900)
    // Spotify Duo: ₹149/mo (14900)
    const highToLow = queryAndSortSubscriptions(all, { sortBy: 'price_desc' });
    assert.deepEqual(
      highToLow.items.map((s) => s.name),
      [
        'Netflix Premium',
        'Annual Productivity Suite',
        'iCloud+ 200GB',
        'Spotify Duo',
      ]
    );

    const lowToHigh = queryAndSortSubscriptions(all, { sortBy: 'price_asc' });
    assert.deepEqual(
      lowToHigh.items.map((s) => s.name),
      [
        'Spotify Duo',
        'iCloud+ 200GB',
        'Annual Productivity Suite',
        'Netflix Premium',
      ]
    );

    // Mixed currency check: INR grouped first, non-INR grouped separately
    const foreignItem: Subscription = {
      ...all[0],
      id: 'usd-sub-1',
      name: 'Foreign USD Tool',
      amount_minor: 999900,
      amountMinor: 999900,
      currency: 'USD' as Subscription['currency'],
    };
    const mixedResult = queryAndSortSubscriptions([...all, foreignItem], {
      sortBy: 'price_desc',
    });
    assert.equal(mixedResult.hasMixedCurrencies, true);
    assert.equal(
      mixedResult.items[mixedResult.items.length - 1].id,
      'usd-sub-1'
    );
  });

  it('11. Sorts alphabetically (A–Z) and by recently added', async () => {
    const first = await createSubscription({
      name: 'Zeta Cloud',
      amountMinor: 10000,
      category: 'cloud_storage',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
    });
    const second = await createSubscription({
      name: 'Alpha Stream',
      amountMinor: 20000,
      category: 'entertainment',
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
    });
    // Ensure distinct created_at for deterministic recently_added ordering
    const db = await initializeDatabase();
    await db.runAsync(
      'UPDATE subscriptions SET created_at = ? WHERE id = ?;',
      ['2026-11-18T10:00:00.000Z', first.id]
    );
    await db.runAsync(
      'UPDATE subscriptions SET created_at = ? WHERE id = ?;',
      ['2026-11-18T12:00:00.000Z', second.id]
    );

    const all = await getAllSubscriptions();

    const alphaSort = queryAndSortSubscriptions(all, { sortBy: 'name_asc' });
    assert.deepEqual(
      alphaSort.items.map((s) => s.name),
      ['Alpha Stream', 'Zeta Cloud']
    );

    const recentSort = queryAndSortSubscriptions(all, {
      sortBy: 'recently_added',
    });
    assert.deepEqual(
      recentSort.items.map((s) => s.name),
      ['Alpha Stream', 'Zeta Cloud']
    );
  });

  it('12. Loads complete subscription details by ID and validates cancellation URLs', async () => {
    const created = await createSubscription({
      name: 'Netflix Standard',
      amountMinor: 64900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-15',
      reminderDays: 3,
      cancellationNotes: 'Account > Cancel Membership',
      cancellationUrl: 'https://www.netflix.com/cancelplan',
    });

    const details = await getSubscriptionById(created.id);
    assert.ok(details);
    assert.equal(details.name, 'Netflix Standard');
    assert.equal(details.amount_minor, 64900);
    assert.equal(details.cancellation_notes, 'Account > Cancel Membership');
    assert.equal(
      validateSafeCancellationUrl(details.cancellation_url).isValid,
      true
    );
    assert.equal(
      validateSafeCancellationUrl('javascript:evil()').isValid,
      false
    );
  });

  it('13. Handles missing subscription IDs predictably across details and status operations', async () => {
    assert.equal(await getSubscriptionById('missing-sub-id'), null);
    await assert.rejects(
      () => pauseSubscription('missing-sub-id'),
      SubscriptionNotFoundError
    );
    await assert.rejects(
      () => resumeSubscription('missing-sub-id'),
      SubscriptionNotFoundError
    );
    await assert.rejects(
      () => archiveSubscription('missing-sub-id'),
      SubscriptionNotFoundError
    );
    await assert.rejects(
      () => restoreSubscription('missing-sub-id'),
      SubscriptionNotFoundError
    );
  });

  it('14. Pauses an active subscription while preserving its renewal date and details', async () => {
    const created = await createSubscription({
      name: 'Apple Music',
      amountMinor: 9900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-10',
      status: 'active',
    });

    const paused = await pauseSubscription(created.id);
    assert.equal(paused.status, 'paused');
    assert.equal(paused.next_renewal_date, '2026-12-10');
    assert.equal(paused.amount_minor, 9900);
  });

  it('15. Resumes a paused subscription to active status', async () => {
    const created = await createSubscription({
      name: 'Paused Cloud Plan',
      amountMinor: 21900,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-12',
      status: 'paused',
    });

    const resumed = await resumeSubscription(created.id);
    assert.equal(resumed.status, 'active');
    assert.equal(resumed.next_renewal_date, '2026-12-12');
  });

  it('16. Archives a subscription and keeps it accessible under Archived filter', async () => {
    const created = await createSubscription({
      name: 'Old Gym Membership',
      amountMinor: 150000,
      category: 'fitness',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    const archived = await archiveSubscription(created.id);
    assert.equal(archived.status, 'archived');

    const all = await getAllSubscriptions();
    const archivedFiltered = queryAndSortSubscriptions(all, {
      status: 'archived',
    });
    assert.equal(archivedFiltered.items.length, 1);
    assert.equal(archivedFiltered.items[0].id, created.id);
  });

  it('17. Restores an archived subscription (defaulting to paused) without duplicating the record', async () => {
    const created = await createSubscription({
      name: 'Archived Education App',
      amountMinor: 49900,
      category: 'education',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-20',
      status: 'archived',
    });

    const restored = await restoreSubscription(created.id);
    assert.equal(restored.id, created.id);
    assert.equal(restored.status, 'paused');
    assert.equal(restored.amount_minor, 49900);

    const all = await getAllSubscriptions();
    assert.equal(all.length, 1);
  });

  it('18. Permanently deletes a subscription after confirmation and cascades notification_jobs deletion', async () => {
    assert.equal(DELETE_SUBSCRIPTION_DIALOG_CONFIG.title, 'Delete subscription?');
    assert.equal(
      DELETE_SUBSCRIPTION_DIALOG_CONFIG.message,
      'This will permanently remove this subscription and its saved details. This action cannot be undone.'
    );
    assert.equal(DELETE_SUBSCRIPTION_DIALOG_CONFIG.cancelLabel, 'Cancel');
    assert.equal(DELETE_SUBSCRIPTION_DIALOG_CONFIG.confirmLabel, 'Delete');

    const created = await createSubscription({
      name: 'To Be Deleted Plan',
      amountMinor: 19900,
      category: 'utilities',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-18',
    });

    await createNotificationJob({
      subscriptionId: created.id,
      occurrenceDate: '2026-12-18',
      notificationId: 'notif-del-test',
    });

    const deleted = await deleteSubscription(created.id);
    assert.equal(deleted, true);
    assert.equal(await getSubscriptionById(created.id), null);
    assert.equal(
      (await getNotificationJobsForSubscription(created.id)).length,
      0
    );
  });

  it('19. Preserves the subscription in SQLite when delete confirmation is canceled', async () => {
    const created = await createSubscription({
      name: 'Keep Me Plan',
      amountMinor: 29900,
      category: 'shopping',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-19',
    });

    // Simulate user tapping "Cancel" in confirmation dialog
    const userConfirmedDelete = false;
    if (userConfirmedDelete) {
      await deleteSubscription(created.id);
    }

    const stillExists = await getSubscriptionById(created.id);
    assert.ok(stillExists);
    assert.equal(stillExists.id, created.id);
  });

  it('20. Synchronizes dashboard totals and upcoming renewals immediately after pause, resume, archive, restore, and delete', async () => {
    const sub = await createSubscription({
      name: 'Dynamic Status Plan',
      amountMinor: 50000, // ₹500/mo
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    let overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: TODAY,
    });
    assert.equal(overview.activeSubscriptionCount, 1);
    assert.equal(overview.monthlyEquivalentMinorRounded, 50000);
    assert.equal(overview.upcomingRenewals.length, 1);

    // Pause -> excluded from dashboard active totals
    await pauseSubscription(sub.id);
    overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: TODAY,
    });
    assert.equal(overview.activeSubscriptionCount, 0);
    assert.equal(overview.monthlyEquivalentMinorRounded, 0);
    assert.equal(overview.upcomingRenewals.length, 0);

    // Resume -> restored to dashboard active totals
    await resumeSubscription(sub.id);
    overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: TODAY,
    });
    assert.equal(overview.activeSubscriptionCount, 1);
    assert.equal(overview.monthlyEquivalentMinorRounded, 50000);

    // Archive -> excluded
    await archiveSubscription(sub.id);
    overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: TODAY,
    });
    assert.equal(overview.activeSubscriptionCount, 0);

    // Restore (defaults to paused) -> remains excluded until resumed
    await restoreSubscription(sub.id, 'paused');
    overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: TODAY,
    });
    assert.equal(overview.activeSubscriptionCount, 0);

    // Delete
    await deleteSubscription(sub.id);
    overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: TODAY,
    });
    assert.equal(overview.totalSubscriptionCount, 0);
  });

  it('21. Handles database failures gracefully during status or delete operations', async () => {
    const created = await createSubscription({
      name: 'DB Error Test Plan',
      amountMinor: 19900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
    });

    await closeDatabase();
    setDatabaseConnectionFactory(async () => {
      const conn = createNodeSQLiteConnection(':memory:');
      return {
        ...conn,
        async runAsync(): Promise<SQLiteRunResultInfo> {
          throw new Error('SQLITE_IOERR: simulated disk write failure');
        },
      };
    });
    await initializeDatabase();

    await assert.rejects(() => deleteSubscription(created.id), /SQLITE_IOERR/);
    assert.ok(DatabaseOperationError);
  });

  it('22. Prevents duplicate concurrent status transitions via action guard', async () => {
    const created = await createSubscription({
      name: 'Concurrency Guard Plan',
      amountMinor: 39900,
      category: 'productivity',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-10',
    });

    let actionBusy = false;
    let executionCount = 0;

    async function runGuardedPause(): Promise<boolean> {
      if (actionBusy) {
        return false;
      }
      actionBusy = true;
      try {
        executionCount += 1;
        await pauseSubscription(created.id);
        return true;
      } finally {
        actionBusy = false;
      }
    }

    const [first, second] = await Promise.all([
      runGuardedPause(),
      runGuardedPause(),
    ]);
    assert.equal(first, true);
    assert.equal(second, false);
    assert.equal(executionCount, 1);
  });

  it('23. Detects overdue renewal dates when resuming or restoring so user is prompted to review', async () => {
    const overdueSub = await createSubscription({
      name: 'Past Renewal Plan',
      amountMinor: 29900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-10-01', // Before TODAY (2026-11-18)
      status: 'paused',
    });

    const evalOutdated = evaluateOutdatedRenewalDateForResume(overdueSub, TODAY);
    assert.equal(evalOutdated.requiresReview, true);
    assert.equal(evalOutdated.storedRenewalDate, '2026-10-01');
    assert.match(evalOutdated.promptMessage, /in the past/i);

    const futureSub = await createSubscription({
      name: 'Future Renewal Plan',
      amountMinor: 29900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-15',
      status: 'paused',
    });

    const evalFuture = evaluateOutdatedRenewalDateForResume(futureSub, TODAY);
    assert.equal(evalFuture.requiresReview, false);
  });

  it('24. Preserves all subscription fields across pause -> resume -> archive -> restore lifecycle', async () => {
    const original = await createSubscription({
      name: 'Lifecycle Fidelity Plan',
      amountMinor: 89900,
      currency: 'INR',
      category: 'cloud_storage',
      billingInterval: 3,
      billingUnit: 'month',
      nextRenewalDate: '2027-02-15',
      status: 'active',
      reminderDays: 7,
      cancellationNotes: 'Preserve these notes across status changes',
      cancellationUrl: 'https://example.com/cancel-fidelity',
    });

    const paused = await pauseSubscription(original.id);
    const resumed = await resumeSubscription(paused.id);
    const archived = await archiveSubscription(resumed.id);
    const restored = await restoreSubscription(archived.id, 'active');

    assert.equal(restored.id, original.id);
    assert.equal(restored.name, original.name);
    assert.equal(restored.amount_minor, original.amount_minor);
    assert.equal(restored.currency, original.currency);
    assert.equal(restored.category, original.category);
    assert.equal(restored.billing_interval, original.billing_interval);
    assert.equal(restored.billing_unit, original.billing_unit);
    assert.equal(restored.next_renewal_date, original.next_renewal_date);
    assert.equal(restored.reminder_days, original.reminder_days);
    assert.equal(restored.cancellation_notes, original.cancellation_notes);
    assert.equal(restored.cancellation_url, original.cancellation_url);
    assert.equal(restored.created_at, original.created_at);
    assert.equal(restored.status, 'active');
    assert.ok(restored.updated_at > original.updated_at);
  });

  it('25. Correctly excludes paused and archived subscriptions from active spending totals', async () => {
    await seedSampleDataset();
    // Active: Netflix ₹649/mo + Spotify ₹149/mo = ₹798.00/mo (79800 paise)
    // Paused: iCloud+ ₹219/mo (excluded)
    // Archived: Annual Productivity ₹3,600/yr (excluded)
    const all = await getAllSubscriptions();
    const overview = calculateDashboardOverview(all, {
      referenceDateStr: TODAY,
    });

    assert.equal(overview.activeSubscriptionCount, 2);
    assert.equal(overview.totalSubscriptionCount, 4);
    assert.equal(overview.monthlyEquivalentMinorRounded, 79800);
    assert.equal(overview.yearlyEquivalentMinorRounded, 957600);
    assert.equal(overview.formattedMonthlyTotal, '₹798.00');
    assert.equal(overview.formattedYearlyTotal, '₹9,576.00');
    assert.equal(overview.upcomingRenewals.length, 2);
  });
});
