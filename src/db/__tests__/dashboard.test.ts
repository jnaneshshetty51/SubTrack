import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  calculateDashboardOverview,
  calculateMonthlyEquivalentMinorExact,
  formatInrFromMinorUnits,
  WEEKS_PER_MONTH_FACTOR,
} from '../../services/billing';
import { Subscription } from '../../types';
import {
  advanceRenewalCalendarDate,
  calculateDaysRemaining,
  evaluateRenewalDate,
  isLeapYear,
} from '../../utils/dates';
import {
  closeDatabase,
  DatabaseConnection,
  DatabaseInitializationError,
  getDatabase,
  initializeDatabase,
  setDatabaseConnectionFactory,
  SQLitePrimitive,
  SQLiteRunResultInfo,
} from '../database';
import {
  archiveSubscription,
  createSubscription,
  deleteSubscription,
  getAllSubscriptions,
  pauseSubscription,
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

describe('SubTrack Phase 3 — Dashboard Billing, Dates & SQLite Overview Tests', () => {
  const REFERENCE_TODAY = '2026-11-18';

  beforeEach(async () => {
    setDatabaseConnectionFactory(async () => createNodeSQLiteConnection(':memory:'));
    await initializeDatabase();
  });

  afterEach(async () => {
    await closeDatabase();
  });

  it('1. Empty database dashboard returns zero totals and empty upcoming renewals', async () => {
    const rows = await getAllSubscriptions();
    assert.equal(rows.length, 0);

    const overview = calculateDashboardOverview(rows, {
      referenceDateStr: REFERENCE_TODAY,
    });

    assert.equal(overview.monthlyEquivalentMinorRounded, 0);
    assert.equal(overview.yearlyEquivalentMinorRounded, 0);
    assert.equal(overview.formattedMonthlyTotal, '₹0.00');
    assert.equal(overview.formattedYearlyTotal, '₹0.00');
    assert.equal(overview.activeSubscriptionCount, 0);
    assert.equal(overview.totalSubscriptionCount, 0);
    assert.equal(overview.nextUpcomingRenewal, null);
    assert.equal(overview.upcomingRenewals.length, 0);
  });

  it('2. Single monthly subscription calculates monthly and yearly equivalents accurately', async () => {
    await createSubscription({
      name: 'Netflix Standard',
      amountMinor: 64900, // ₹649.00
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
    });

    const rows = await getAllSubscriptions();
    const overview = calculateDashboardOverview(rows, {
      referenceDateStr: REFERENCE_TODAY,
    });

    assert.equal(overview.monthlyEquivalentMinorRounded, 64900);
    assert.equal(overview.yearlyEquivalentMinorRounded, 778800);
    assert.equal(overview.formattedMonthlyTotal, '₹649.00');
    assert.equal(overview.formattedYearlyTotal, '₹7,788.00');
    assert.equal(overview.activeSubscriptionCount, 1);
  });

  it('3. Multiple monthly subscriptions sum accurately', async () => {
    await createSubscription({
      name: 'Netflix',
      amountMinor: 64900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
    });
    await createSubscription({
      name: 'Spotify',
      amountMinor: 11900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
    });
    await createSubscription({
      name: 'YouTube Premium',
      amountMinor: 14900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-10',
    });

    const rows = await getAllSubscriptions();
    const overview = calculateDashboardOverview(rows, {
      referenceDateStr: REFERENCE_TODAY,
    });

    // 649 + 119 + 149 = 917 -> ₹917.00/mo, ₹11,004.00/yr
    assert.equal(overview.monthlyEquivalentMinorRounded, 91700);
    assert.equal(overview.yearlyEquivalentMinorRounded, 1100400);
    assert.equal(overview.formattedMonthlyTotal, '₹917.00');
    assert.equal(overview.formattedYearlyTotal, '₹11,004.00');
    assert.equal(overview.activeSubscriptionCount, 3);
  });

  it('4. Yearly subscription normalization (₹1,200 every year = ₹100.00 monthly) without premature rounding', async () => {
    await createSubscription({
      name: 'Annual Domain Plan',
      amountMinor: 120000, // ₹1,200.00/yr
      category: 'productivity',
      billingInterval: 1,
      billingUnit: 'year',
      nextRenewalDate: '2027-01-01',
    });

    const rows = await getAllSubscriptions();
    const overview = calculateDashboardOverview(rows, {
      referenceDateStr: REFERENCE_TODAY,
    });

    assert.equal(overview.monthlyEquivalentMinorRounded, 10000);
    assert.equal(overview.yearlyEquivalentMinorRounded, 120000);
    assert.equal(overview.formattedMonthlyTotal, '₹100.00');
    assert.equal(overview.formattedYearlyTotal, '₹1,200.00');
  });

  it('5. Quarterly subscription normalization (₹900 every 3 months = ₹300.00 monthly)', async () => {
    await createSubscription({
      name: 'Quarterly Gym Pass',
      amountMinor: 90000, // ₹900.00 every 3 months
      category: 'fitness',
      billingInterval: 3,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-15',
    });

    const rows = await getAllSubscriptions();
    const overview = calculateDashboardOverview(rows, {
      referenceDateStr: REFERENCE_TODAY,
    });

    assert.equal(overview.monthlyEquivalentMinorRounded, 30000);
    assert.equal(overview.yearlyEquivalentMinorRounded, 360000);
    assert.equal(overview.formattedMonthlyTotal, '₹300.00');
    assert.equal(overview.formattedYearlyTotal, '₹3,600.00');
  });

  it('6. Weekly subscription normalization uses amount * (365.2425 / 7 / 12) / billingInterval', async () => {
    await createSubscription({
      name: 'Weekly Meal Box',
      amountMinor: 50000, // ₹500.00 every week
      category: 'shopping',
      billingInterval: 1,
      billingUnit: 'week',
      nextRenewalDate: '2026-11-25',
    });

    const rows = await getAllSubscriptions();
    const overview = calculateDashboardOverview(rows, {
      referenceDateStr: REFERENCE_TODAY,
    });

    const expectedMonthlyExact = 50000 * WEEKS_PER_MONTH_FACTOR;
    const expectedYearlyExact = expectedMonthlyExact * 12;

    assert.equal(
      calculateMonthlyEquivalentMinorExact(50000, 1, 'week'),
      expectedMonthlyExact
    );
    assert.equal(
      overview.monthlyEquivalentMinorRounded,
      Math.round(expectedMonthlyExact)
    );
    assert.equal(
      overview.yearlyEquivalentMinorRounded,
      Math.round(expectedYearlyExact)
    );
  });

  it('7. Paused subscriptions are excluded from spending totals and upcoming renewals', async () => {
    await createSubscription({
      name: 'Active Plan',
      amountMinor: 20000,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
      status: 'active',
    });

    await createSubscription({
      name: 'Paused Plan',
      amountMinor: 80000,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-20',
      status: 'paused',
    });

    const rows = await getAllSubscriptions();
    const overview = calculateDashboardOverview(rows, {
      referenceDateStr: REFERENCE_TODAY,
    });

    assert.equal(overview.activeSubscriptionCount, 1);
    assert.equal(overview.totalSubscriptionCount, 2);
    assert.equal(overview.monthlyEquivalentMinorRounded, 20000);
    assert.equal(overview.upcomingRenewals.length, 1);
    assert.equal(overview.upcomingRenewals[0].subscription.name, 'Active Plan');
  });

  it('8. Archived subscriptions are excluded from spending totals and upcoming renewals', async () => {
    await createSubscription({
      name: 'Active Cloud',
      amountMinor: 15000,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
      status: 'active',
    });

    await createSubscription({
      name: 'Archived Legacy App',
      amountMinor: 99900,
      category: 'utilities',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-19',
      status: 'archived',
    });

    const rows = await getAllSubscriptions();
    const overview = calculateDashboardOverview(rows, {
      referenceDateStr: REFERENCE_TODAY,
    });

    assert.equal(overview.activeSubscriptionCount, 1);
    assert.equal(overview.monthlyEquivalentMinorRounded, 15000);
    assert.equal(overview.upcomingRenewals.length, 1);
    assert.equal(overview.upcomingRenewals[0].subscription.name, 'Active Cloud');
  });

  it('9. Formats INR currency using Indian lakh and crore number grouping (e.g. ₹1,24,999.00)', () => {
    assert.equal(formatInrFromMinorUnits(0), '₹0.00');
    assert.equal(formatInrFromMinorUnits(64900), '₹649.00');
    assert.equal(formatInrFromMinorUnits(124700), '₹1,247.00');
    assert.equal(formatInrFromMinorUnits(1496400), '₹14,964.00');
    assert.equal(formatInrFromMinorUnits(12499900), '₹1,24,999.00');
    assert.equal(formatInrFromMinorUnits(1000000000), '₹1,00,00,000.00');
  });

  it('10. Sorts upcoming renewals by actual occurrence date (not alphabetically) and caps at 5 items', async () => {
    const items = [
      { name: 'Alpha Service', date: '2026-12-25', amount: 10000 },
      { name: 'Zeta Service', date: '2026-11-20', amount: 20000 },
      { name: 'Beta Service', date: '2026-12-10', amount: 30000 },
      { name: 'Omega Service', date: '2026-11-22', amount: 40000 },
      { name: 'Gamma Service', date: '2026-12-01', amount: 50000 },
      { name: 'Delta Service', date: '2026-12-15', amount: 60000 },
    ];

    for (const item of items) {
      await createSubscription({
        name: item.name,
        amountMinor: item.amount,
        category: 'entertainment',
        billingInterval: 1,
        billingUnit: 'month',
        nextRenewalDate: item.date,
      });
    }

    const rows = await getAllSubscriptions();
    const overview = calculateDashboardOverview(rows, {
      upcomingLimit: 5,
      referenceDateStr: REFERENCE_TODAY,
    });

    assert.equal(overview.upcomingRenewals.length, 5);
    assert.deepEqual(
      overview.upcomingRenewals.map((r) => r.subscription.name),
      [
        'Zeta Service', // 2026-11-20
        'Omega Service', // 2026-11-22
        'Gamma Service', // 2026-12-01
        'Beta Service', // 2026-12-10
        'Delta Service', // 2026-12-15 (Alpha 2026-12-25 is 6th and excluded by limit=5)
      ]
    );
    assert.equal(overview.nextUpcomingRenewal?.subscription.name, 'Zeta Service');
  });

  it('11. Handles renewal due today accurately', () => {
    const evaluation = evaluateRenewalDate('2026-11-18', '2026-11-18');
    assert.equal(evaluation.daysRemaining, 0);
    assert.equal(evaluation.status, 'due_today');
    assert.equal(evaluation.statusLabel, 'Due today');
    assert.equal(evaluation.formattedDate, '18 Nov 2026');
  });

  it('12. Marks overdue renewals clearly without silently advancing stored next_renewal_date', async () => {
    const created = await createSubscription({
      name: 'Overdue Storage Plan',
      amountMinor: 21900,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-10',
    });

    const rows = await getAllSubscriptions();
    const overview = calculateDashboardOverview(rows, {
      referenceDateStr: '2026-11-18',
    });

    assert.equal(overview.upcomingRenewals.length, 1);
    const item = overview.upcomingRenewals[0];
    assert.equal(item.renewal.status, 'overdue');
    assert.equal(item.renewal.daysRemaining, -8);
    assert.match(item.renewal.statusLabel, /^Overdue/);

    // Stored date in SQLite must remain untouched
    const reloaded = await getAllSubscriptions();
    assert.equal(reloaded[0].id, created.id);
    assert.equal(reloaded[0].next_renewal_date, '2026-11-10');
  });

  it('13. Handles leap-year calendar calculations accurately', () => {
    assert.equal(isLeapYear(2024), true);
    assert.equal(isLeapYear(2025), false);
    assert.equal(isLeapYear(2000), true);
    assert.equal(isLeapYear(1900), false);

    // 2024 is a leap year: Feb 28 -> Mar 1 is 2 days
    assert.equal(calculateDaysRemaining('2024-03-01', '2024-02-28'), 2);
    // 2026 is not a leap year: Feb 28 -> Mar 1 is 1 day
    assert.equal(calculateDaysRemaining('2026-03-01', '2026-02-28'), 1);

    // Advancing leap day 2024-02-29 by 1 year clamps to 2025-02-28
    assert.equal(advanceRenewalCalendarDate('2024-02-29', 1, 'year'), '2025-02-28');
    // Advancing 2024-02-29 by 4 years lands on 2028-02-29
    assert.equal(advanceRenewalCalendarDate('2024-02-29', 4, 'year'), '2028-02-29');
  });

  it('14. Handles month-end calendar clamping accurately', () => {
    // Jan 31 + 1 month in non-leap year -> Feb 28
    assert.equal(advanceRenewalCalendarDate('2026-01-31', 1, 'month'), '2026-02-28');
    // Jan 31 + 1 month in leap year -> Feb 29
    assert.equal(advanceRenewalCalendarDate('2024-01-31', 1, 'month'), '2024-02-29');
    // Mar 31 + 1 month -> Apr 30
    assert.equal(advanceRenewalCalendarDate('2026-03-31', 1, 'month'), '2026-04-30');
    // Oct 31 + 3 months (quarterly) -> Jan 31 next year
    assert.equal(advanceRenewalCalendarDate('2026-10-31', 3, 'month'), '2027-01-31');
  });

  it('15. Propagates database loading failure cleanly so UI can render Retry state', async () => {
    await closeDatabase();
    setDatabaseConnectionFactory(async () => {
      throw new Error('Disk I/O simulated failure');
    });

    await assert.rejects(
      () => getDatabase(),
      (err: unknown) =>
        err instanceof DatabaseInitializationError &&
        /Disk I\/O simulated failure/.test(err.message)
    );
  });

  it('16. Refreshes dashboard overview accurately after create, update, pause, resume, archive, and delete', async () => {
    const sub1 = await createSubscription({
      name: 'Music Plan',
      amountMinor: 11900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-01',
    });

    let overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: REFERENCE_TODAY,
    });
    assert.equal(overview.monthlyEquivalentMinorRounded, 11900);
    assert.equal(overview.activeSubscriptionCount, 1);

    // Update amount to ₹179.00
    await updateSubscription(sub1.id, { amountMinor: 17900 });
    overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: REFERENCE_TODAY,
    });
    assert.equal(overview.monthlyEquivalentMinorRounded, 17900);

    // Pause -> excluded from active spending
    await pauseSubscription(sub1.id);
    overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: REFERENCE_TODAY,
    });
    assert.equal(overview.monthlyEquivalentMinorRounded, 0);
    assert.equal(overview.activeSubscriptionCount, 0);

    // Resume -> included again
    await resumeSubscription(sub1.id);
    overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: REFERENCE_TODAY,
    });
    assert.equal(overview.monthlyEquivalentMinorRounded, 17900);
    assert.equal(overview.activeSubscriptionCount, 1);

    // Archive -> excluded
    await archiveSubscription(sub1.id);
    overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: REFERENCE_TODAY,
    });
    assert.equal(overview.monthlyEquivalentMinorRounded, 0);

    // Delete -> database empty
    await deleteSubscription(sub1.id);
    overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: REFERENCE_TODAY,
    });
    assert.equal(overview.totalSubscriptionCount, 0);
  });

  it('17. Excludes non-INR subscriptions from INR spending totals and surfaces currencyExclusionNote', async () => {
    const inrSub = await createSubscription({
      name: 'Local Streaming INR',
      amountMinor: 49900,
      currency: 'INR',
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
    });

    // Simulate a legacy or imported non-INR subscription record in memory
    const nonInrRecord: Subscription = {
      ...inrSub,
      id: 'foreign-usd-sub',
      name: 'Foreign SaaS Tool',
      amount_minor: 2000, // $20.00
      amountMinor: 2000,
      amount: 20,
      currency: 'USD' as Subscription['currency'],
    };

    const overview = calculateDashboardOverview([inrSub, nonInrRecord], {
      referenceDateStr: REFERENCE_TODAY,
    });

    assert.equal(overview.monthlyEquivalentMinorRounded, 49900);
    assert.equal(overview.formattedMonthlyTotal, '₹499.00');
    assert.equal(overview.activeSubscriptionCount, 2);
    assert.equal(overview.activeInrSubscriptionCount, 1);
    assert.equal(overview.excludedNonInrCount, 1);
    assert.deepEqual(overview.excludedCurrencies, ['USD']);
    assert.ok(overview.currencyExclusionNote);
    assert.match(overview.currencyExclusionNote, /excluded from INR/i);
  });
});
