import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateMonthlyEquivalent,
  calculateTotalMonthlySpending,
  calculateTotalYearlySpending,
  calculateYearlyEquivalent,
  forecastSpending,
  formatInrFromMinorUnits,
  getBillingSummary,
  getNext30DaysSpending,
  getNext90DaysSpending,
  WEEKS_PER_MONTH_FACTOR,
} from '../../services/billing';
import {
  evaluateSubscriptionRenewal,
  getDaysUntilRenewal,
  getNextRenewalDate,
  getRenewalOccurrences,
  isRenewalOverdue,
} from '../../services/renewal';
import { Subscription } from '../../types';
import { SubscriptionValidationError } from '../../utils/validation';

function makeTestSubscription(
  overrides: Partial<Subscription> = {}
): Subscription {
  const amountMinor = overrides.amount_minor ?? overrides.amountMinor ?? 64900;
  const interval =
    overrides.billing_interval ?? overrides.billingInterval ?? 1;
  const unit = overrides.billing_unit ?? overrides.billingUnit ?? 'month';
  const nextDate =
    overrides.next_renewal_date ?? overrides.nextRenewalDate ?? '2026-12-01';
  const anchorDate =
    overrides.billing_anchor_date ??
    overrides.billingAnchorDate ??
    nextDate;

  return {
    id: overrides.id ?? 'sub-test-1',
    name: overrides.name ?? 'Test Subscription',
    amount_minor: amountMinor,
    amountMinor,
    amount: amountMinor / 100,
    currency: overrides.currency ?? 'INR',
    category: overrides.category ?? 'entertainment',
    billing_interval: interval,
    billingInterval: interval,
    billing_unit: unit,
    billingUnit: unit,
    billingCycle: overrides.billingCycle ?? 'monthly',
    next_renewal_date: nextDate,
    nextRenewalDate: nextDate,
    billing_anchor_date: anchorDate,
    billingAnchorDate: anchorDate,
    status: overrides.status ?? 'active',
    reminder_days: overrides.reminder_days ?? 3,
    reminderDays: overrides.reminderDays ?? 3,
    reminderPreference: overrides.reminderPreference ?? '3_days',
    cancellation_notes: overrides.cancellation_notes ?? null,
    cancellationNotes: overrides.cancellationNotes ?? null,
    cancellation_url: overrides.cancellation_url ?? null,
    cancellationUrl: overrides.cancellationUrl ?? null,
    created_at: overrides.created_at ?? '2026-11-01T00:00:00.000Z',
    createdAt: overrides.createdAt ?? '2026-11-01T00:00:00.000Z',
    updated_at: overrides.updated_at ?? '2026-11-01T00:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-11-01T00:00:00.000Z',
  };
}

describe('SubTrack Phase 6 — Centralized Billing Engine, Recurrence & Forecast Tests', () => {
  const REF_DATE = '2026-11-18';

  it('1. Weekly billing normalization (₹100 weekly ≈ ₹434.81 monthly equivalent)', () => {
    const weeklySub = makeTestSubscription({
      amount_minor: 10000, // ₹100.00
      billing_interval: 1,
      billing_unit: 'week',
    });

    const monthlyExact = calculateMonthlyEquivalent(weeklySub);
    const yearlyExact = calculateYearlyEquivalent(weeklySub);

    assert.equal(monthlyExact, 10000 * WEEKS_PER_MONTH_FACTOR);
    assert.equal(yearlyExact, monthlyExact * 12);
    assert.equal(formatInrFromMinorUnits(monthlyExact), '₹434.81');
    assert.equal(formatInrFromMinorUnits(yearlyExact), '₹5,217.75');
  });

  it('2. Monthly billing normalization (₹649 monthly = ₹649.00 monthly equivalent)', () => {
    const monthlySub = makeTestSubscription({
      amount_minor: 64900,
      billing_interval: 1,
      billing_unit: 'month',
    });

    const monthlyExact = calculateMonthlyEquivalent(monthlySub);
    const yearlyExact = calculateYearlyEquivalent(monthlySub);

    assert.equal(monthlyExact, 64900);
    assert.equal(yearlyExact, 778800);
    assert.equal(formatInrFromMinorUnits(monthlyExact), '₹649.00');
    assert.equal(formatInrFromMinorUnits(yearlyExact), '₹7,788.00');
  });

  it('3. Quarterly billing normalization (₹900 every 3 months = ₹300.00 monthly equivalent)', () => {
    const quarterlySub = makeTestSubscription({
      amount_minor: 90000, // ₹900.00
      billing_interval: 3,
      billing_unit: 'month',
    });

    const monthlyExact = calculateMonthlyEquivalent(quarterlySub);
    const yearlyExact = calculateYearlyEquivalent(quarterlySub);

    assert.equal(monthlyExact, 30000);
    assert.equal(yearlyExact, 360000);
    assert.equal(formatInrFromMinorUnits(monthlyExact), '₹300.00');
    assert.equal(formatInrFromMinorUnits(yearlyExact), '₹3,600.00');
  });

  it('4. Yearly billing normalization (₹1,200 yearly = ₹100.00 monthly equivalent)', () => {
    const yearlySub = makeTestSubscription({
      amount_minor: 120000, // ₹1,200.00
      billing_interval: 1,
      billing_unit: 'year',
    });

    const monthlyExact = calculateMonthlyEquivalent(yearlySub);
    const yearlyExact = calculateYearlyEquivalent(yearlySub);

    assert.equal(monthlyExact, 10000);
    assert.equal(yearlyExact, 120000);
    assert.equal(formatInrFromMinorUnits(monthlyExact), '₹100.00');
    assert.equal(formatInrFromMinorUnits(yearlyExact), '₹1,200.00');
  });

  it('5. Custom billing intervals (e.g. every 2 weeks, every 6 months, every 2 years)', () => {
    const biWeekly = makeTestSubscription({
      amount_minor: 20000,
      billing_interval: 2,
      billing_unit: 'week',
    });
    assert.equal(
      calculateMonthlyEquivalent(biWeekly),
      (20000 * WEEKS_PER_MONTH_FACTOR) / 2
    );

    const sixMonths = makeTestSubscription({
      amount_minor: 180000, // ₹1,800 every 6 months -> ₹300/mo
      billing_interval: 6,
      billing_unit: 'month',
    });
    assert.equal(calculateMonthlyEquivalent(sixMonths), 30000);

    const twoYears = makeTestSubscription({
      amount_minor: 240000, // ₹2,400 every 2 years -> ₹100/mo
      billing_interval: 2,
      billing_unit: 'year',
    });
    assert.equal(calculateMonthlyEquivalent(twoYears), 10000);
  });

  it('6. Multiple active subscriptions sum without premature rounding', () => {
    // ₹100/year (833.3333... paise/mo) + ₹200/year (1666.6666... paise/mo) = 2500 paise/mo (₹25.00/mo)
    const subA = makeTestSubscription({
      id: 'sub-a',
      amount_minor: 10000,
      billing_interval: 1,
      billing_unit: 'year',
    });
    const subB = makeTestSubscription({
      id: 'sub-b',
      amount_minor: 20000,
      billing_interval: 1,
      billing_unit: 'year',
    });

    const totalMonthly = calculateTotalMonthlySpending([subA, subB]);
    const totalYearly = calculateTotalYearlySpending([subA, subB]);

    assert.equal(Math.round(totalMonthly), 2500);
    assert.equal(Math.round(totalYearly), 30000);
    assert.equal(formatInrFromMinorUnits(totalMonthly), '₹25.00');
    assert.equal(formatInrFromMinorUnits(totalYearly), '₹300.00');
  });

  it('7. Paused subscription exclusion from spending totals and forecasts', () => {
    const active = makeTestSubscription({
      id: 'active-1',
      amount_minor: 50000,
      next_renewal_date: '2026-11-25',
      status: 'active',
    });
    const paused = makeTestSubscription({
      id: 'paused-1',
      amount_minor: 90000,
      next_renewal_date: '2026-11-22',
      status: 'paused',
    });

    assert.equal(calculateTotalMonthlySpending([active, paused]), 50000);
    const forecast = getNext30DaysSpending([active, paused], REF_DATE);
    assert.equal(forecast.projectedTotalMinor, 50000);
    assert.equal(forecast.occurrenceCount, 1);
  });

  it('8. Archived subscription exclusion from spending totals and forecasts', () => {
    const active = makeTestSubscription({
      id: 'active-1',
      amount_minor: 30000,
      next_renewal_date: '2026-11-28',
      status: 'active',
    });
    const archived = makeTestSubscription({
      id: 'archived-1',
      amount_minor: 75000,
      next_renewal_date: '2026-11-20',
      status: 'archived',
    });

    assert.equal(calculateTotalMonthlySpending([active, archived]), 30000);
    const forecast = getNext30DaysSpending([active, archived], REF_DATE);
    assert.equal(forecast.projectedTotalMinor, 30000);
    assert.equal(forecast.occurrenceCount, 1);
  });

  it('9. Formats INR currency consistently with Indian lakh/crore grouping', () => {
    assert.equal(formatInrFromMinorUnits(0), '₹0.00');
    assert.equal(formatInrFromMinorUnits(43481.25), '₹434.81');
    assert.equal(formatInrFromMinorUnits(64900), '₹649.00');
    assert.equal(formatInrFromMinorUnits(12499900), '₹1,24,999.00');
    assert.equal(formatInrFromMinorUnits(250000000), '₹25,00,000.00');
  });

  it('10. Excludes non-INR subscriptions from INR totals and forecasts without combining currencies', () => {
    const inrSub = makeTestSubscription({
      id: 'inr-1',
      amount_minor: 64900,
      currency: 'INR',
      next_renewal_date: '2026-11-25',
    });
    const usdSub = makeTestSubscription({
      id: 'usd-1',
      amount_minor: 2000,
      currency: 'USD' as Subscription['currency'],
      next_renewal_date: '2026-11-26',
    });

    const summary = getBillingSummary([inrSub, usdSub], REF_DATE);
    assert.equal(summary.monthlyEquivalentMinor, 64900);
    assert.equal(summary.excludedNonInrCount, 1);
    assert.deepEqual(summary.excludedCurrencies, ['USD']);
    assert.equal(summary.next30DaysForecast.projectedTotalMinor, 64900);
    assert.equal(summary.next30DaysForecast.excludedNonInrCount, 1);
  });

  it('11. Preserves January 31 billing-day anchor across February into March 31 and April 30', () => {
    const jan31Sub = makeTestSubscription({
      next_renewal_date: '2026-01-31',
      billing_anchor_date: '2026-01-31',
      billing_interval: 1,
      billing_unit: 'month',
    });

    const occurrences = getRenewalOccurrences(
      jan31Sub,
      '2026-01-01',
      '2026-05-31'
    );
    assert.deepEqual(occurrences, [
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
    ]);
  });

  it('12. Recovers original 31st billing-day anchor after February 28 month-end clamping', () => {
    const clampedFebSub = makeTestSubscription({
      next_renewal_date: '2026-02-28',
      billing_anchor_date: '2026-01-31',
      billing_interval: 1,
      billing_unit: 'month',
    });
    const afterFebOccurrences = getRenewalOccurrences(
      clampedFebSub,
      '2026-02-01',
      '2026-04-30'
    );
    assert.deepEqual(afterFebOccurrences, [
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
  });

  it('13. Handles leap-year February 29 in monthly recurrence (2024-01-31 -> 2024-02-29 -> 2024-03-31)', () => {
    const leapMonthlySub = makeTestSubscription({
      next_renewal_date: '2024-01-31',
      billing_anchor_date: '2024-01-31',
      billing_interval: 1,
      billing_unit: 'month',
    });

    const occurrences = getRenewalOccurrences(
      leapMonthlySub,
      '2024-01-01',
      '2024-04-30'
    );
    assert.deepEqual(occurrences, [
      '2024-01-31',
      '2024-02-29',
      '2024-03-31',
      '2024-04-30',
    ]);
  });

  it('14. Handles yearly leap-day recurrence (2024-02-29 -> 2025-02-28 -> 2026-02-28 -> 2027-02-28 -> 2028-02-29)', () => {
    const leapYearlySub = makeTestSubscription({
      next_renewal_date: '2024-02-29',
      billing_anchor_date: '2024-02-29',
      billing_interval: 1,
      billing_unit: 'year',
    });

    const occurrences = getRenewalOccurrences(
      leapYearlySub,
      '2024-01-01',
      '2028-12-31'
    );
    assert.deepEqual(occurrences, [
      '2024-02-29',
      '2025-02-28',
      '2026-02-28',
      '2027-02-28',
      '2028-02-29',
    ]);
  });

  it('15. Generates weekly recurrence dates accurately', () => {
    const weeklySub = makeTestSubscription({
      next_renewal_date: '2026-11-01',
      billing_interval: 1,
      billing_unit: 'week',
    });

    const occurrences = getRenewalOccurrences(
      weeklySub,
      '2026-11-01',
      '2026-11-29'
    );
    assert.deepEqual(occurrences, [
      '2026-11-01',
      '2026-11-08',
      '2026-11-15',
      '2026-11-22',
      '2026-11-29',
    ]);
  });

  it('16. Generates quarterly recurrence dates accurately (every 3 months)', () => {
    const quarterlySub = makeTestSubscription({
      next_renewal_date: '2026-01-31',
      billing_anchor_date: '2026-01-31',
      billing_interval: 3,
      billing_unit: 'month',
    });

    const occurrences = getRenewalOccurrences(
      quarterlySub,
      '2026-01-01',
      '2026-12-31'
    );
    assert.deepEqual(occurrences, [
      '2026-01-31',
      '2026-04-30',
      '2026-07-31',
      '2026-10-31',
    ]);
  });

  it('17. Generates custom interval recurrence dates accurately (e.g. every 2 weeks and every 2 months)', () => {
    const biWeeklySub = makeTestSubscription({
      next_renewal_date: '2026-11-01',
      billing_interval: 2,
      billing_unit: 'week',
    });
    assert.deepEqual(
      getRenewalOccurrences(biWeeklySub, '2026-11-01', '2026-11-30'),
      ['2026-11-01', '2026-11-15', '2026-11-29']
    );

    const biMonthlySub = makeTestSubscription({
      next_renewal_date: '2026-01-15',
      billing_interval: 2,
      billing_unit: 'month',
    });
    assert.deepEqual(
      getRenewalOccurrences(biMonthlySub, '2026-01-01', '2026-07-31'),
      ['2026-01-15', '2026-03-15', '2026-05-15', '2026-07-15']
    );
  });

  it('18. Identifies renewal due today accurately', () => {
    const dueTodaySub = makeTestSubscription({
      next_renewal_date: REF_DATE,
      status: 'active',
    });

    assert.equal(getDaysUntilRenewal(REF_DATE, REF_DATE), 0);
    assert.equal(isRenewalOverdue(dueTodaySub, REF_DATE), false);

    const detail = evaluateSubscriptionRenewal(dueTodaySub, REF_DATE);
    assert.equal(detail.isDueToday, true);
    assert.equal(detail.isOverdue, false);
    assert.equal(detail.lifecycleStatus, 'due_today');
    assert.equal(detail.statusLabel, 'Due today');
    assert.equal(detail.projectedRenewalDate, REF_DATE);
  });

  it('19. Identifies renewal due tomorrow accurately', () => {
    const tomorrowSub = makeTestSubscription({
      next_renewal_date: '2026-11-19',
      status: 'active',
    });

    assert.equal(getDaysUntilRenewal('2026-11-19', REF_DATE), 1);
    const detail = evaluateSubscriptionRenewal(tomorrowSub, REF_DATE);
    assert.equal(detail.daysUntilStoredRenewal, 1);
    assert.equal(detail.lifecycleStatus, 'upcoming');
    assert.equal(detail.statusLabel, 'In 1 day');
  });

  it('20. Detects overdue renewals, calculates days overdue and next projected renewal without marking paid', () => {
    const overdueSub = makeTestSubscription({
      next_renewal_date: '2026-11-15', // 3 days before REF_DATE (2026-11-18)
      billing_interval: 1,
      billing_unit: 'month',
      status: 'active',
    });

    assert.equal(isRenewalOverdue(overdueSub, REF_DATE), true);
    assert.equal(getNextRenewalDate(overdueSub, REF_DATE), '2026-12-15');

    const detail = evaluateSubscriptionRenewal(overdueSub, REF_DATE);
    assert.equal(detail.isOverdue, true);
    assert.equal(detail.daysOverdue, 3);
    assert.equal(detail.daysUntilStoredRenewal, -3);
    assert.equal(detail.storedRenewalDate, '2026-11-15');
    assert.equal(detail.projectedRenewalDate, '2026-12-15');
    assert.equal(detail.overdueExplanation, 'Renewal date was 3 days ago.');
    assert.equal(
      detail.projectedRenewalNote,
      'Next projected renewal: 15 Dec 2026'
    );
    // Stored date on subscription object remains untouched
    assert.equal(overdueSub.next_renewal_date, '2026-11-15');
  });

  it('21. Generates multiple occurrences within an inclusive date window [startDate, endDate]', () => {
    const weeklySub = makeTestSubscription({
      amount_minor: 15000, // ₹150/wk
      next_renewal_date: '2026-11-18',
      billing_interval: 1,
      billing_unit: 'week',
    });

    // Window [2026-11-18, 2026-12-09] has exact boundary hits on both startDate and endDate (4 occurrences)
    const forecast = forecastSpending([weeklySub], '2026-11-18', '2026-12-09');
    assert.equal(forecast.occurrenceCount, 4);
    assert.equal(forecast.projectedTotalMinor, 60000);
    assert.deepEqual(
      forecast.occurrences.map((o) => o.occurrenceDate),
      ['2026-11-18', '2026-11-25', '2026-12-02', '2026-12-09']
    );
  });

  it('22. Forecasts next 30 days spending accurately from scheduled occurrences', () => {
    const sub1 = makeTestSubscription({
      id: 's1',
      name: 'Netflix',
      amount_minor: 64900,
      billing_interval: 1,
      billing_unit: 'month',
      next_renewal_date: '2026-11-25', // Inside 30 days from 2026-11-18
    });
    const sub2 = makeTestSubscription({
      id: 's2',
      name: 'Later Quarterly',
      amount_minor: 90000,
      billing_interval: 3,
      billing_unit: 'month',
      next_renewal_date: '2027-01-10', // Outside 30 days
    });

    const forecast30 = getNext30DaysSpending([sub1, sub2], REF_DATE);
    assert.equal(forecast30.startDate, '2026-11-18');
    assert.equal(forecast30.endDate, '2026-12-18');
    assert.equal(forecast30.occurrenceCount, 1);
    assert.equal(forecast30.projectedTotalMinor, 64900);
    assert.equal(forecast30.formattedProjectedTotal, '₹649.00');
  });

  it('23. Forecasts next 90 days spending accurately across multiple renewals', () => {
    const monthlySub = makeTestSubscription({
      id: 'm1',
      name: 'Spotify',
      amount_minor: 11900, // ₹119/mo
      billing_interval: 1,
      billing_unit: 'month',
      next_renewal_date: '2026-11-25', // Renews Nov 25, Dec 25, Jan 25 within 90 days (up to 2027-02-16)
    });

    const forecast90 = getNext90DaysSpending([monthlySub], REF_DATE);
    assert.equal(forecast90.startDate, '2026-11-18');
    assert.equal(forecast90.endDate, '2027-02-16');
    assert.equal(forecast90.occurrenceCount, 3);
    assert.equal(forecast90.projectedTotalMinor, 35700);
    assert.equal(forecast90.formattedProjectedTotal, '₹357.00');
  });

  it('24. Includes full yearly payment (₹1,200) in 30-day forecast when renewing next week', () => {
    const yearlySubDueSoon = makeTestSubscription({
      id: 'y1',
      name: 'Annual Domain',
      amount_minor: 120000, // ₹1,200.00/year
      billing_interval: 1,
      billing_unit: 'year',
      next_renewal_date: '2026-11-25', // 7 days after REF_DATE
    });

    const forecast30 = getNext30DaysSpending([yearlySubDueSoon], REF_DATE);
    // Must contribute full ₹1,200.00 (120000 paise), NOT ₹100 monthly equivalent!
    assert.equal(forecast30.occurrenceCount, 1);
    assert.equal(forecast30.projectedTotalMinor, 120000);
    assert.equal(forecast30.formattedProjectedTotal, '₹1,200.00');
  });

  it('25. Handles empty subscription lists cleanly in summary and forecasts', () => {
    const summary = getBillingSummary([], REF_DATE);
    assert.equal(summary.activeSubscriptionCount, 0);
    assert.equal(summary.monthlyEquivalentMinor, 0);
    assert.equal(summary.annualEquivalentMinor, 0);
    assert.equal(summary.overdueRenewalCount, 0);
    assert.equal(summary.next30DaysForecast.projectedTotalMinor, 0);
    assert.equal(summary.next90DaysForecast.projectedTotalMinor, 0);
  });

  it('26. Rejects invalid calendar dates (e.g. Feb 30 or non-leap Feb 29)', () => {
    assert.throws(
      () => getDaysUntilRenewal('2026-02-30', REF_DATE),
      SubscriptionValidationError
    );
    assert.throws(
      () => getDaysUntilRenewal('2025-02-29', REF_DATE),
      SubscriptionValidationError
    );
    assert.throws(
      () => forecastSpending([], '2026-02-30', '2026-03-15'),
      SubscriptionValidationError
    );
  });

  it('27. Rejects invalid billing intervals (0, negative, fractional, NaN)', () => {
    for (const badInterval of [0, -2, 1.5, Number.NaN]) {
      const badSub = makeTestSubscription({
        billing_interval: badInterval,
        billingInterval: badInterval,
      });
      assert.throws(
        () => calculateMonthlyEquivalent(badSub),
        SubscriptionValidationError
      );
      assert.throws(
        () => getRenewalOccurrences(badSub, '2026-11-01', '2026-12-01'),
        SubscriptionValidationError
      );
    }
  });

  it('28. Never mutates input subscription objects or arrays', () => {
    const sub = Object.freeze(
      makeTestSubscription({
        next_renewal_date: '2026-10-15', // Overdue
        billing_interval: 1,
        billing_unit: 'month',
      })
    );
    const list = Object.freeze([sub]);

    const summary = getBillingSummary(list, REF_DATE);
    assert.equal(summary.overdueRenewalCount, 1);
    assert.equal(sub.next_renewal_date, '2026-10-15');
  });

  it('29. Performs timezone-independent calendar day arithmetic', () => {
    assert.equal(getDaysUntilRenewal('2026-11-18', '2026-11-18'), 0);
    assert.equal(getDaysUntilRenewal('2026-11-25', '2026-11-18'), 7);
    assert.equal(getDaysUntilRenewal('2026-11-11', '2026-11-18'), -7);
  });

  it('30. Calculates recurrences and day differences accurately across year boundaries', () => {
    const dec31Sub = makeTestSubscription({
      next_renewal_date: '2026-12-31',
      billing_anchor_date: '2026-12-31',
      billing_interval: 1,
      billing_unit: 'month',
    });

    const occurrences = getRenewalOccurrences(
      dec31Sub,
      '2026-12-01',
      '2027-03-31'
    );
    assert.deepEqual(occurrences, [
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
    ]);

    assert.equal(getDaysUntilRenewal('2027-01-01', '2026-12-31'), 1);
  });

  it('31. Performance: computes full billing summary and 30/90-day forecasts for 1,000 subscriptions efficiently', () => {
    const largeList: Subscription[] = [];
    const units: Array<'week' | 'month' | 'year'> = ['week', 'month', 'year'];

    for (let i = 0; i < 1000; i += 1) {
      const day = String((i % 28) + 1).padStart(2, '0');
      const month = String((i % 12) + 1).padStart(2, '0');
      largeList.push(
        makeTestSubscription({
          id: `perf-sub-${i}`,
          name: `Service ${i}`,
          amount_minor: ((i % 20) + 1) * 10000,
          billing_interval: (i % 3) + 1,
          billing_unit: units[i % 3],
          next_renewal_date: `2026-${month}-${day}`,
        })
      );
    }

    const startMs = Date.now();
    const summary = getBillingSummary(largeList, REF_DATE);
    const elapsedMs = Date.now() - startMs;

    assert.equal(summary.activeSubscriptionCount, 1000);
    assert.ok(summary.monthlyEquivalentMinor > 0);
    assert.ok(summary.next90DaysForecast.occurrenceCount > 0);
    assert.ok(
      elapsedMs < 500,
      `Expected 1,000 subscriptions to compute in <500ms, took ${elapsedMs}ms`
    );
  });
});
