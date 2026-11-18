import { APP_CONFIG } from '../constants/app';
import {
  BillingSummary,
  BillingUnit,
  CurrencyCode,
  ForecastOccurrence,
  SpendingForecastResult,
  Subscription,
  UpcomingRenewalSummaryItem,
} from '../types';
import {
  formatIndianIntegerGrouping,
  formatInrFromMinorUnits,
  formatSubscriptionOriginalAmount,
  isInrCurrency,
} from '../utils/currency';
import {
  addCalendarDays,
  formatLocalCalendarDate,
  getTodayCalendarDateString,
  parseCalendarDateStrict,
} from '../utils/date';
import {
  isValidBillingInterval,
  isValidBillingUnit,
  isValidMinorAmount,
  SubscriptionValidationError,
} from '../utils/validation';
import {
  evaluateSubscriptionRenewal,
  getRenewalOccurrences,
  getUpcomingRenewals,
  isRenewalOverdue,
} from './renewal';

export {
  formatIndianIntegerGrouping,
  formatInrFromMinorUnits,
  formatSubscriptionOriginalAmount,
};

export const WEEKS_PER_MONTH_FACTOR = 365.2425 / 7 / 12;

export type UpcomingRenewalItem = UpcomingRenewalSummaryItem;

export interface DashboardBillingOverview extends BillingSummary {
  monthlyEquivalentMinorRounded: number;
  yearlyEquivalentMinorRounded: number;
  yearlyEquivalentMinorExact: number;
  formattedMonthlyTotal: string;
  formattedYearlyTotal: string;
  upcomingRenewals: ReadonlyArray<UpcomingRenewalSummaryItem>;
}

export type SubscriptionBillingInput = Pick<
  Subscription,
  | 'amount_minor'
  | 'amountMinor'
  | 'amount'
  | 'billing_interval'
  | 'billingInterval'
  | 'billing_unit'
  | 'billingUnit'
>;

/**
 * Formats a billing interval + unit into a clear human-readable frequency label.
 */
export function formatBillingFrequency(
  billingInterval: number,
  billingUnit: BillingUnit
): string {
  const interval =
    Number.isFinite(billingInterval) && billingInterval > 0 ? billingInterval : 1;

  if (interval === 1) {
    switch (billingUnit) {
      case 'week':
        return 'Every week';
      case 'month':
        return 'Every month';
      case 'year':
        return 'Every year';
    }
  }

  if (interval === 3 && billingUnit === 'month') {
    return 'Every 3 months';
  }

  return `Every ${interval} ${billingUnit}s`;
}

/**
 * Calculates the exact (unrounded) monthly equivalent in minor units (paise) for raw parameters:
 * - Weekly:  amount * (365.2425 / 7 / 12) / billingInterval
 * - Monthly: amount / billingInterval
 * - Yearly:  amount / (12 * billingInterval)
 */
export function calculateMonthlyEquivalentMinorExact(
  amountMinor: number,
  billingInterval: number,
  billingUnit: BillingUnit
): number {
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
    return 0;
  }
  if (!Number.isFinite(billingInterval) || billingInterval <= 0) {
    return 0;
  }

  switch (billingUnit) {
    case 'week':
      return (amountMinor * WEEKS_PER_MONTH_FACTOR) / billingInterval;
    case 'month':
      return amountMinor / billingInterval;
    case 'year':
      return amountMinor / (12 * billingInterval);
  }
}

/**
 * Calculates the exact (unrounded) yearly equivalent in minor units (paise):
 * Yearly equivalent = monthly equivalent * 12
 */
export function calculateYearlyEquivalentMinorExact(
  amountMinor: number,
  billingInterval: number,
  billingUnit: BillingUnit
): number {
  return (
    calculateMonthlyEquivalentMinorExact(
      amountMinor,
      billingInterval,
      billingUnit
    ) * 12
  );
}

/**
 * Validates and calculates the exact monthly equivalent in integer minor units (paise)
 * for a subscription object without premature rounding.
 */
export function calculateMonthlyEquivalent(
  subscription: Partial<SubscriptionBillingInput>
): number {
  if (!subscription || typeof subscription !== 'object') {
    throw new SubscriptionValidationError('Invalid subscription input');
  }

  const amountMinor =
    subscription.amount_minor !== undefined
      ? subscription.amount_minor
      : subscription.amountMinor !== undefined
      ? subscription.amountMinor
      : subscription.amount !== undefined
      ? Math.round(subscription.amount * 100)
      : 0;

  if (!isValidMinorAmount(amountMinor)) {
    throw new SubscriptionValidationError(
      'Subscription amount_minor must be a positive integer',
      { amount_minor: 'Must be a positive integer in minor units' }
    );
  }

  const billingInterval =
    subscription.billing_interval !== undefined
      ? subscription.billing_interval
      : (subscription.billingInterval as number);

  if (!isValidBillingInterval(billingInterval)) {
    throw new SubscriptionValidationError(
      `Invalid billing interval: ${String(billingInterval)}`,
      { billing_interval: 'Billing interval must be a positive integer' }
    );
  }

  const billingUnit = (subscription.billing_unit ??
    subscription.billingUnit) as BillingUnit;

  if (!isValidBillingUnit(billingUnit)) {
    throw new SubscriptionValidationError(
      `Invalid billing unit: ${String(billingUnit)}`,
      { billing_unit: 'Billing unit must be week, month, or year' }
    );
  }

  return calculateMonthlyEquivalentMinorExact(
    amountMinor,
    billingInterval,
    billingUnit
  );
}

/**
 * Validates and calculates the exact yearly equivalent in minor units (paise)
 * for a subscription object (`monthlyEquivalent * 12`).
 */
export function calculateYearlyEquivalent(
  subscription: Partial<SubscriptionBillingInput>
): number {
  return calculateMonthlyEquivalent(subscription) * 12;
}

/**
 * Calculates the exact total monthly spending in minor units (paise)
 * across all active INR subscriptions without premature rounding.
 */
export function calculateTotalMonthlySpending(
  subscriptions: ReadonlyArray<Subscription>
): number {
  let totalMinorExact = 0;

  for (const sub of subscriptions) {
    if (sub.status !== 'active') {
      continue;
    }
    if (!isInrCurrency(sub.currency)) {
      continue;
    }
    totalMinorExact += calculateMonthlyEquivalent(sub);
  }

  return totalMinorExact;
}

/**
 * Calculates the exact total yearly spending in minor units (paise)
 * across all active INR subscriptions (`calculateTotalMonthlySpending * 12`).
 */
export function calculateTotalYearlySpending(
  subscriptions: ReadonlyArray<Subscription>
): number {
  return calculateTotalMonthlySpending(subscriptions) * 12;
}

/**
 * Forecasts actual scheduled renewal occurrences within the inclusive calendar window `[startDate, endDate]`.
 *
 * - Includes only `status === 'active'` subscriptions.
 * - Aggregates INR subscriptions only (tracks non-INR active subscriptions in `excludedNonInrCount`).
 * - Counts each scheduled occurrence within `[startDate, endDate]` once.
 * - Does NOT invent completed payments for overdue subscriptions:
 *   any active INR subscription with `next_renewal_date < startDate` is reported separately in
 *   `unresolvedOverdueMinor` and `unresolvedOverdueCount`, while its future projected occurrences
 *   falling inside `[startDate, endDate]` are counted in `projectedTotalMinor`.
 */
export function forecastSpending(
  subscriptions: ReadonlyArray<Subscription>,
  startDate: string,
  endDate: string
): SpendingForecastResult {
  parseCalendarDateStrict(startDate, 'startDate');
  parseCalendarDateStrict(endDate, 'endDate');

  if (endDate < startDate) {
    return {
      startDate,
      endDate,
      currency: APP_CONFIG.defaultCurrency,
      projectedTotalMinor: 0,
      formattedProjectedTotal: formatInrFromMinorUnits(0),
      occurrenceCount: 0,
      occurrences: [],
      unresolvedOverdueMinor: 0,
      formattedUnresolvedOverdue: formatInrFromMinorUnits(0),
      unresolvedOverdueCount: 0,
      excludedNonInrCount: 0,
    };
  }

  const occurrences: ForecastOccurrence[] = [];
  let projectedTotalMinor = 0;
  let unresolvedOverdueMinor = 0;
  let unresolvedOverdueCount = 0;
  let excludedNonInrCount = 0;

  for (const sub of subscriptions) {
    if (sub.status !== 'active') {
      continue;
    }

    if (!isInrCurrency(sub.currency)) {
      excludedNonInrCount += 1;
      continue;
    }

    const amountMinor =
      sub.amount_minor ?? sub.amountMinor ?? Math.round((sub.amount ?? 0) * 100);
    const storedRenewalDate = sub.next_renewal_date ?? sub.nextRenewalDate;

    const wasOverdueBeforeWindow = storedRenewalDate < startDate;
    if (wasOverdueBeforeWindow) {
      unresolvedOverdueMinor += amountMinor;
      unresolvedOverdueCount += 1;
    }

    const datesInWindow = getRenewalOccurrences(sub, startDate, endDate);
    for (const occDate of datesInWindow) {
      projectedTotalMinor += amountMinor;
      occurrences.push({
        subscriptionId: sub.id,
        subscriptionName: sub.name,
        occurrenceDate: occDate,
        formattedOccurrenceDate: formatLocalCalendarDate(occDate),
        amountMinor,
        formattedAmount: formatInrFromMinorUnits(amountMinor),
        currency: APP_CONFIG.defaultCurrency,
        isProjectedFromOverdue: wasOverdueBeforeWindow && occDate > storedRenewalDate,
      });
    }
  }

  occurrences.sort((a, b) => {
    const dateCmp = a.occurrenceDate.localeCompare(b.occurrenceDate);
    if (dateCmp !== 0) {
      return dateCmp;
    }
    const nameCmp = a.subscriptionName.localeCompare(
      b.subscriptionName,
      undefined,
      { sensitivity: 'base' }
    );
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.subscriptionId.localeCompare(b.subscriptionId);
  });

  return {
    startDate,
    endDate,
    currency: APP_CONFIG.defaultCurrency,
    projectedTotalMinor,
    formattedProjectedTotal: formatInrFromMinorUnits(projectedTotalMinor),
    occurrenceCount: occurrences.length,
    occurrences,
    unresolvedOverdueMinor,
    formattedUnresolvedOverdue: formatInrFromMinorUnits(unresolvedOverdueMinor),
    unresolvedOverdueCount,
    excludedNonInrCount,
  };
}

/**
 * Forecasts scheduled INR spending over the next 30 calendar days (`[referenceDate, referenceDate + 30 days]` inclusive).
 */
export function getNext30DaysSpending(
  subscriptions: ReadonlyArray<Subscription>,
  referenceDate: string = getTodayCalendarDateString()
): SpendingForecastResult {
  parseCalendarDateStrict(referenceDate, 'referenceDate');
  const endDate = addCalendarDays(referenceDate, 30);
  return forecastSpending(subscriptions, referenceDate, endDate);
}

/**
 * Forecasts scheduled INR spending over the next 90 calendar days (`[referenceDate, referenceDate + 90 days]` inclusive).
 */
export function getNext90DaysSpending(
  subscriptions: ReadonlyArray<Subscription>,
  referenceDate: string = getTodayCalendarDateString()
): SpendingForecastResult {
  parseCalendarDateStrict(referenceDate, 'referenceDate');
  const endDate = addCalendarDays(referenceDate, 90);
  return forecastSpending(subscriptions, referenceDate, endDate);
}

/**
 * Sorts and maps active subscriptions into upcoming renewal items.
 */
export function getUpcomingRenewalItems(
  subscriptions: ReadonlyArray<Subscription>,
  options: {
    limit?: number;
    referenceDateStr?: string;
  } = {}
): ReadonlyArray<UpcomingRenewalSummaryItem> {
  const {
    limit = 5,
    referenceDateStr = getTodayCalendarDateString(),
  } = options;
  return getUpcomingRenewals(subscriptions, referenceDateStr, limit);
}

/**
 * Computes the centralized `BillingSummary` for Dashboard and analytics screens.
 */
export function getBillingSummary(
  subscriptions: ReadonlyArray<Subscription>,
  referenceDate: string = getTodayCalendarDateString(),
  options: { upcomingLimit?: number } = {}
): BillingSummary {
  parseCalendarDateStrict(referenceDate, 'referenceDate');
  const { upcomingLimit = 5 } = options;

  const activeSubscriptions = subscriptions.filter(
    (sub) => sub.status === 'active'
  );
  const activeInrSubscriptions: Subscription[] = [];
  const nonInrCurrenciesSet = new Set<string>();
  let excludedNonInrCount = 0;
  let overdueRenewalCount = 0;

  for (const sub of activeSubscriptions) {
    if (isRenewalOverdue(sub, referenceDate)) {
      overdueRenewalCount += 1;
    }

    const currency = (sub.currency ?? 'INR').toUpperCase();
    if (currency === 'INR') {
      activeInrSubscriptions.push(sub);
    } else {
      excludedNonInrCount += 1;
      nonInrCurrenciesSet.add(currency);
    }
  }

  const monthlyEquivalentMinorExact =
    calculateTotalMonthlySpending(activeInrSubscriptions);
  const annualEquivalentMinorExact = monthlyEquivalentMinorExact * 12;

  const monthlyEquivalentMinor = Math.round(monthlyEquivalentMinorExact);
  const annualEquivalentMinor = Math.round(annualEquivalentMinorExact);

  const upcomingRenewalList = getUpcomingRenewals(
    subscriptions,
    referenceDate,
    upcomingLimit
  );

  const next30DaysForecast = getNext30DaysSpending(subscriptions, referenceDate);
  const next90DaysForecast = getNext90DaysSpending(subscriptions, referenceDate);

  const excludedCurrencies = Array.from(nonInrCurrenciesSet);
  const currencyExclusionNote =
    excludedNonInrCount > 0
      ? `${excludedNonInrCount} active ${
          excludedNonInrCount === 1 ? 'subscription' : 'subscriptions'
        } in ${excludedCurrencies.join(', ')} ${
          excludedNonInrCount === 1 ? 'is' : 'are'
        } excluded from INR (₹) spending totals.`
      : null;

  return {
    referenceDate,
    currency: APP_CONFIG.defaultCurrency,
    activeSubscriptionCount: activeSubscriptions.length,
    activeInrSubscriptionCount: activeInrSubscriptions.length,
    totalSubscriptionCount: subscriptions.length,
    overdueRenewalCount,
    monthlyEquivalentMinorExact,
    annualEquivalentMinorExact,
    monthlyEquivalentMinor,
    annualEquivalentMinor,
    formattedMonthlyEquivalent: formatInrFromMinorUnits(
      monthlyEquivalentMinorExact,
      { alwaysShowDecimals: true }
    ),
    formattedAnnualEquivalent: formatInrFromMinorUnits(
      annualEquivalentMinorExact,
      { alwaysShowDecimals: true }
    ),
    nextUpcomingRenewal: upcomingRenewalList[0] ?? null,
    upcomingRenewalList,
    next30DaysForecast,
    next90DaysForecast,
    excludedNonInrCount,
    excludedCurrencies,
    currencyExclusionNote,
  };
}

/**
 * Computes the real-time Dashboard overview using the centralized `getBillingSummary` engine.
 */
export function calculateDashboardOverview(
  subscriptions: ReadonlyArray<Subscription>,
  options: {
    upcomingLimit?: number;
    referenceDateStr?: string;
  } = {}
): DashboardBillingOverview {
  const {
    upcomingLimit = 5,
    referenceDateStr = getTodayCalendarDateString(),
  } = options;

  const summary = getBillingSummary(subscriptions, referenceDateStr, {
    upcomingLimit,
  });

  return {
    ...summary,
    yearlyEquivalentMinorExact: summary.annualEquivalentMinorExact,
    monthlyEquivalentMinorRounded: summary.monthlyEquivalentMinor,
    yearlyEquivalentMinorRounded: summary.annualEquivalentMinor,
    formattedMonthlyTotal: summary.formattedMonthlyEquivalent,
    formattedYearlyTotal: summary.formattedAnnualEquivalent,
    upcomingRenewals: summary.upcomingRenewalList,
  };
}

export {
  evaluateSubscriptionRenewal,
  getRenewalOccurrences,
  getUpcomingRenewals,
  isRenewalOverdue,
};
