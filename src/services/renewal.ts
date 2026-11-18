import {
  BillingUnit,
  RenewalEvaluationDetail,
  Subscription,
  SubscriptionLifecycleDisplayStatus,
  UpcomingRenewalSummaryItem,
} from '../types';
import {
  formatInrFromMinorUnits,
  formatSubscriptionOriginalAmount,
} from '../utils/currency';
import {
  formatLocalCalendarDate,
  getDaysUntilRenewalStrict,
  getTodayCalendarDateString,
  parseCalendarDateStrict,
  stepAnchorRecurrenceDate,
  toEpochDayNumber,
} from '../utils/date';
import {
  isValidBillingInterval,
  isValidBillingUnit,
  SubscriptionValidationError,
} from '../utils/validation';

export const MAX_OCCURRENCES_PER_QUERY = 5_000;

export type SubscriptionRecurrenceInput = Pick<
  Subscription,
  | 'next_renewal_date'
  | 'nextRenewalDate'
  | 'billing_anchor_date'
  | 'billingAnchorDate'
  | 'billing_interval'
  | 'billingInterval'
  | 'billing_unit'
  | 'billingUnit'
> & {
  status?: Subscription['status'];
};

function extractRecurrenceFields(sub: SubscriptionRecurrenceInput): {
  storedRenewalDate: string;
  anchorDate: string;
  billingInterval: number;
  billingUnit: BillingUnit;
  status: Subscription['status'];
} {
  if (!sub || typeof sub !== 'object') {
    throw new SubscriptionValidationError('Invalid subscription object');
  }

  const storedRenewalDate = (
    sub.next_renewal_date ??
    sub.nextRenewalDate ??
    ''
  ).trim();
  parseCalendarDateStrict(storedRenewalDate, 'next_renewal_date');

  const rawAnchor = (
    sub.billing_anchor_date ??
    sub.billingAnchorDate ??
    storedRenewalDate
  ).trim();
  const anchorParsed = parseCalendarDateStrict(
    rawAnchor || storedRenewalDate,
    'billing_anchor_date'
  );
  // Ensure anchor's day-of-month is preserved while starting no later than storedRenewalDate
  const anchorDate =
    rawAnchor <= storedRenewalDate
      ? rawAnchor
      : `${storedRenewalDate.slice(0, 8)}${String(anchorParsed.day).padStart(2, '0')}`;
  const validAnchorDate = (() => {
    try {
      parseCalendarDateStrict(anchorDate);
      return anchorDate;
    } catch {
      return storedRenewalDate;
    }
  })();

  const billingInterval =
    sub.billing_interval !== undefined
      ? sub.billing_interval
      : (sub.billingInterval as number);
  if (!isValidBillingInterval(billingInterval)) {
    throw new SubscriptionValidationError(
      `Invalid billing interval: ${String(billingInterval)}`,
      { billing_interval: 'Billing interval must be a positive integer' }
    );
  }

  const billingUnit = (sub.billing_unit ?? sub.billingUnit) as BillingUnit;
  if (!isValidBillingUnit(billingUnit)) {
    throw new SubscriptionValidationError(
      `Invalid billing unit: ${String(billingUnit)}`,
      { billing_unit: 'Billing unit must be week, month, or year' }
    );
  }

  return {
    storedRenewalDate,
    anchorDate: validAnchorDate,
    billingInterval,
    billingUnit,
    status: sub.status ?? 'active',
  };
}

/**
 * Estimates the minimum non-negative step index `k >= 0` from `anchorDate` such that
 * the k-th occurrence is near or just before `targetDate`.
 */
function estimateInitialStepIndex(
  anchorDateStr: string,
  targetDateStr: string,
  billingInterval: number,
  billingUnit: BillingUnit
): number {
  if (targetDateStr <= anchorDateStr) {
    return 0;
  }

  const anchor = parseCalendarDateStrict(anchorDateStr);
  const target = parseCalendarDateStrict(targetDateStr);

  if (billingUnit === 'week') {
    const diffDays = toEpochDayNumber(target) - toEpochDayNumber(anchor);
    const cycleDays = billingInterval * 7;
    return Math.max(0, Math.floor(diffDays / cycleDays) - 1);
  }

  if (billingUnit === 'month') {
    const diffMonths =
      (target.year - anchor.year) * 12 + (target.month - anchor.month);
    return Math.max(0, Math.floor(diffMonths / billingInterval) - 1);
  }

  // billingUnit === 'year'
  const diffYears = target.year - anchor.year;
  return Math.max(0, Math.floor(diffYears / billingInterval) - 1);
}

/**
 * Returns the signed integer number of calendar days from `referenceDate` to `renewalDate`.
 * - `0` = due today
 * - `> 0` = future (`N` days until renewal)
 * - `< 0` = overdue (`Math.abs(N)` days ago)
 */
export function getDaysUntilRenewal(
  renewalDate: string,
  referenceDate: string = getTodayCalendarDateString()
): number {
  return getDaysUntilRenewalStrict(renewalDate, referenceDate);
}

/**
 * Checks whether an active subscription's stored `next_renewal_date` is strictly before `referenceDate`.
 * Paused and archived subscriptions return `false`.
 */
export function isRenewalOverdue(
  subscription: Pick<
    Subscription,
    'next_renewal_date' | 'nextRenewalDate' | 'status'
  >,
  referenceDate: string = getTodayCalendarDateString()
): boolean {
  const status = subscription.status ?? 'active';
  if (status !== 'active') {
    return false;
  }
  const storedRenewalDate = (
    subscription.next_renewal_date ??
    subscription.nextRenewalDate ??
    ''
  ).trim();
  parseCalendarDateStrict(storedRenewalDate, 'next_renewal_date');
  parseCalendarDateStrict(referenceDate, 'referenceDate');

  return storedRenewalDate < referenceDate;
}

/**
 * Computes the next projected renewal date (`YYYY-MM-DD`) on or after `referenceDate`
 * while preserving the subscription's billing-day anchor across month-end and leap-year boundaries.
 * Never mutates the input subscription object or SQLite.
 */
export function getNextRenewalDate(
  subscription: SubscriptionRecurrenceInput,
  referenceDate: string = getTodayCalendarDateString()
): string {
  parseCalendarDateStrict(referenceDate, 'referenceDate');
  const { storedRenewalDate, anchorDate, billingInterval, billingUnit } =
    extractRecurrenceFields(subscription);

  if (storedRenewalDate >= referenceDate) {
    return storedRenewalDate;
  }

  let step = estimateInitialStepIndex(
    anchorDate,
    referenceDate,
    billingInterval,
    billingUnit
  );

  for (let guard = 0; guard < MAX_OCCURRENCES_PER_QUERY; guard += 1) {
    const candidate = stepAnchorRecurrenceDate(
      anchorDate,
      billingInterval,
      billingUnit,
      step
    );
    if (candidate >= referenceDate && candidate >= storedRenewalDate) {
      return candidate;
    }
    step += 1;
  }

  return storedRenewalDate;
}

/**
 * Generates all scheduled renewal occurrence dates (`YYYY-MM-DD`) for `subscription`
 * within the inclusive calendar window `[startDate, endDate]`.
 *
 * - Respects weekly, monthly, quarterly (`3 month`), yearly, and custom intervals.
 * - Preserves the original billing-day anchor across short months (`Jan 31 -> Feb 28/29 -> Mar 31 -> Apr 30`)
 *   and leap years (`2024-02-29 -> 2025-02-28 -> ... -> 2028-02-29`).
 * - Never generates occurrences earlier than the subscription's stored `next_renewal_date`.
 * - Bounded and O(k) in the number of occurrences inside the requested window.
 */
export function getRenewalOccurrences(
  subscription: SubscriptionRecurrenceInput,
  startDate: string,
  endDate: string
): string[] {
  parseCalendarDateStrict(startDate, 'startDate');
  parseCalendarDateStrict(endDate, 'endDate');

  const { storedRenewalDate, anchorDate, billingInterval, billingUnit } =
    extractRecurrenceFields(subscription);

  if (endDate < startDate || endDate < storedRenewalDate) {
    return [];
  }

  const effectiveStart =
    storedRenewalDate > startDate ? storedRenewalDate : startDate;

  let step = estimateInitialStepIndex(
    anchorDate,
    effectiveStart,
    billingInterval,
    billingUnit
  );

  const occurrences: string[] = [];

  for (let guard = 0; guard < MAX_OCCURRENCES_PER_QUERY; guard += 1) {
    const candidate = stepAnchorRecurrenceDate(
      anchorDate,
      billingInterval,
      billingUnit,
      step
    );
    step += 1;

    if (candidate < effectiveStart) {
      continue;
    }
    if (candidate > endDate) {
      break;
    }
    occurrences.push(candidate);
  }

  return occurrences;
}

/**
 * Evaluates full renewal status, overdue status, days remaining, and next projected renewal
 * for a subscription relative to `referenceDate`.
 * Distinguishes `due_today`, `upcoming`, `overdue`, `paused`, and `archived`.
 */
export function evaluateSubscriptionRenewal(
  subscription: SubscriptionRecurrenceInput,
  referenceDate: string = getTodayCalendarDateString()
): RenewalEvaluationDetail {
  parseCalendarDateStrict(referenceDate, 'referenceDate');
  const { storedRenewalDate, anchorDate, status } =
    extractRecurrenceFields(subscription);

  const daysUntilStoredRenewal = getDaysUntilRenewalStrict(
    storedRenewalDate,
    referenceDate
  );
  const formattedStoredDate = formatLocalCalendarDate(storedRenewalDate);

  const projectedRenewalDate = getNextRenewalDate(subscription, referenceDate);
  const formattedProjectedDate = formatLocalCalendarDate(projectedRenewalDate);
  const daysUntilProjectedRenewal = getDaysUntilRenewalStrict(
    projectedRenewalDate,
    referenceDate
  );

  const isActive = status === 'active';
  const isOverdue = isActive && daysUntilStoredRenewal < 0;
  const isDueToday = isActive && daysUntilStoredRenewal === 0;
  const daysOverdue = daysUntilStoredRenewal < 0 ? Math.abs(daysUntilStoredRenewal) : 0;

  let lifecycleStatus: SubscriptionLifecycleDisplayStatus;
  if (status === 'paused') {
    lifecycleStatus = 'paused';
  } else if (status === 'archived') {
    lifecycleStatus = 'archived';
  } else if (isOverdue) {
    lifecycleStatus = 'overdue';
  } else if (isDueToday) {
    lifecycleStatus = 'due_today';
  } else {
    lifecycleStatus = 'upcoming';
  }

  const urgencyStatus: 'overdue' | 'due_today' | 'upcoming' =
    daysUntilStoredRenewal < 0
      ? 'overdue'
      : daysUntilStoredRenewal === 0
      ? 'due_today'
      : 'upcoming';

  const statusLabel =
    urgencyStatus === 'overdue'
      ? daysOverdue === 1
        ? 'Overdue (1 day ago)'
        : `Overdue (${daysOverdue} days ago)`
      : urgencyStatus === 'due_today'
      ? 'Due today'
      : daysUntilStoredRenewal === 1
      ? 'In 1 day'
      : `In ${daysUntilStoredRenewal} days`;

  const overdueExplanation =
    daysUntilStoredRenewal < 0
      ? daysOverdue === 1
        ? 'Renewal date was 1 day ago.'
        : `Renewal date was ${daysOverdue} days ago.`
      : null;

  const projectedRenewalNote =
    daysUntilStoredRenewal < 0
      ? `Next projected renewal: ${formattedProjectedDate}`
      : null;

  return {
    storedRenewalDate,
    formattedStoredDate,
    anchorDate,
    projectedRenewalDate,
    formattedProjectedDate,
    daysUntilStoredRenewal,
    daysRemaining: daysUntilStoredRenewal,
    daysOverdue,
    daysUntilProjectedRenewal,
    isOverdue,
    isDueToday,
    lifecycleStatus,
    status: urgencyStatus,
    statusLabel,
    overdueExplanation,
    projectedRenewalNote,
    dateString: storedRenewalDate,
    formattedDate: formattedStoredDate,
  };
}

const WEEKS_PER_MONTH = 365.2425 / 7 / 12;

function computeMonthlyMinorInternal(
  amountMinor: number,
  interval: number,
  unit: BillingUnit
): number {
  switch (unit) {
    case 'week':
      return (amountMinor * WEEKS_PER_MONTH) / interval;
    case 'month':
      return amountMinor / interval;
    case 'year':
      return amountMinor / (12 * interval);
  }
}

function formatFrequencyInternal(interval: number, unit: BillingUnit): string {
  if (interval === 1) {
    return `Every ${unit}`;
  }
  if (interval === 3 && unit === 'month') {
    return 'Every 3 months';
  }
  return `Every ${interval} ${unit}s`;
}

/**
 * Returns active subscriptions sorted by their upcoming renewal date, up to `limit`.
 */
export function getUpcomingRenewals(
  subscriptions: ReadonlyArray<Subscription>,
  referenceDate: string = getTodayCalendarDateString(),
  limit = 5
): ReadonlyArray<UpcomingRenewalSummaryItem> {
  parseCalendarDateStrict(referenceDate, 'referenceDate');

  const active = subscriptions.filter((sub) => sub.status === 'active');

  const sorted = [...active].sort((a, b) => {
    const dateA = a.next_renewal_date ?? a.nextRenewalDate;
    const dateB = b.next_renewal_date ?? b.nextRenewalDate;
    const cmp = dateA.localeCompare(dateB);
    if (cmp !== 0) {
      return cmp;
    }
    const createdA = a.created_at ?? a.createdAt ?? '';
    const createdB = b.created_at ?? b.createdAt ?? '';
    const createdCmp = createdA.localeCompare(createdB);
    if (createdCmp !== 0) {
      return createdCmp;
    }
    return a.id.localeCompare(b.id);
  });

  const sliced = limit > 0 ? sorted.slice(0, limit) : sorted;

  return sliced.map((sub) => {
    const amountMinor =
      sub.amount_minor ?? sub.amountMinor ?? Math.round((sub.amount ?? 0) * 100);
    const interval = sub.billing_interval ?? sub.billingInterval ?? 1;
    const unit = sub.billing_unit ?? sub.billingUnit ?? 'month';
    const monthlyExact = computeMonthlyMinorInternal(amountMinor, interval, unit);
    const yearlyExact = monthlyExact * 12;

    return {
      subscription: sub,
      renewal: evaluateSubscriptionRenewal(sub, referenceDate),
      formattedOriginalAmount: formatSubscriptionOriginalAmount(
        amountMinor,
        sub.currency
      ),
      formattedFrequency: formatFrequencyInternal(interval, unit),
      monthlyEquivalentMinorExact: monthlyExact,
      yearlyEquivalentMinorExact: yearlyExact,
      formattedMonthlyEquivalent: formatInrFromMinorUnits(monthlyExact),
      formattedYearlyEquivalent: formatInrFromMinorUnits(yearlyExact),
    };
  });
}
