import {
  APP_CONFIG,
  CATEGORY_OPTIONS,
  SUPPORTED_CATEGORIES,
} from '../constants/app';
import {
  CurrencyCode,
  SpendingForecastResult,
  Subscription,
  SubscriptionCategory,
} from '../types';
import {
  formatInrFromMinorUnits,
  formatSubscriptionOriginalAmount,
  isInrCurrency,
} from '../utils/currency';
import {
  getTodayCalendarDateString,
  parseCalendarDateStrict,
} from '../utils/date';
import {
  calculateMonthlyEquivalent,
  calculateYearlyEquivalent,
  formatBillingFrequency,
  getBillingSummary,
  getNext30DaysSpending,
  getNext90DaysSpending,
} from './billing';

export const FORECAST_DISCLAIMER_NOTE =
  'Forecasts are estimates based on your saved subscription schedules. Actual charges may differ.';

export interface CategorySpendingItem {
  category: SubscriptionCategory;
  label: string;
  activeCount: number;
  monthlyMinorExact: number;
  monthlyMinor: number;
  annualMinorExact: number;
  annualMinor: number;
  formattedMonthly: string;
  formattedAnnual: string;
  /** Exact percentage of total monthly INR spending (0 to 100). */
  percentage: number;
  /** Percentage rounded to 1 decimal place (or integer when whole). */
  percentageRounded: number;
  formattedPercentage: string;
}

export interface TopSubscriptionItem {
  rank: number;
  subscription: Subscription;
  id: string;
  name: string;
  category: SubscriptionCategory;
  categoryLabel: string;
  currency: CurrencyCode;
  amountMinor: number;
  billingInterval: number;
  billingUnit: Subscription['billing_unit'];
  billingFrequencyLabel: string;
  formattedOriginalBilling: string;
  monthlyEquivalentMinorExact: number;
  monthlyEquivalentMinor: number;
  formattedMonthlyEquivalent: string;
  annualEquivalentMinorExact: number;
  annualEquivalentMinor: number;
  formattedAnnualEquivalent: string;
}

export interface SpendingInsightsOverview {
  currency: CurrencyCode;
  monthlyEquivalentMinorExact: number;
  monthlyEquivalentMinor: number;
  formattedMonthlyEquivalent: string;
  annualEquivalentMinorExact: number;
  annualEquivalentMinor: number;
  formattedAnnualEquivalent: string;
  averageMonthlyMinorExact: number;
  averageMonthlyMinor: number;
  formattedAverageMonthlyEquivalent: string;
  activeSubscriptionCount: number;
  activeInrSubscriptionCount: number;
  pausedSubscriptionCount: number;
  archivedSubscriptionCount: number;
  totalSubscriptionCount: number;
  excludedNonInrCount: number;
  excludedCurrencies: ReadonlyArray<string>;
  currencyExclusionNote: string | null;
}

export interface SpendingInsightsSummary {
  referenceDate: string;
  hasAnySubscriptions: boolean;
  hasActiveSubscriptions: boolean;
  hasActiveInrSubscriptions: boolean;
  overview: SpendingInsightsOverview;
  /** All 9 supported categories sorted by highest monthly spending first. */
  categoryBreakdown: ReadonlyArray<CategorySpendingItem>;
  /** Only categories with at least one active INR subscription, sorted by highest monthly spending first. */
  activeCategories: ReadonlyArray<CategorySpendingItem>;
  next30DaysForecast: SpendingForecastResult;
  next90DaysForecast: SpendingForecastResult;
  forecastDisclaimer: string;
  topSubscriptions: ReadonlyArray<TopSubscriptionItem>;
}

const CATEGORY_LABEL_MAP: Readonly<Record<SubscriptionCategory, string>> =
  CATEGORY_OPTIONS.reduce(
    (acc, item) => {
      acc[item.value] = item.label;
      return acc;
    },
    {} as Record<SubscriptionCategory, string>
  );

/**
 * Returns the human-readable display label for a `SubscriptionCategory`.
 */
export function getCategoryDisplayLabel(category: SubscriptionCategory): string {
  return CATEGORY_LABEL_MAP[category] ?? 'Other';
}

/**
 * Formats a percentage value (`0`–`100`) cleanly for display (e.g., `100%`, `42.5%`, `0%`).
 */
export function formatSpendingPercentage(percentage: number): string {
  if (!Number.isFinite(percentage) || percentage <= 0) {
    return '0%';
  }
  const roundedOneDecimal = Math.round(percentage * 10) / 10;
  if (Number.isInteger(roundedOneDecimal)) {
    return `${roundedOneDecimal}%`;
  }
  return `${roundedOneDecimal.toFixed(1)}%`;
}

/**
 * Calculates the category-wise spending breakdown across all 9 supported categories
 * for active INR subscriptions, sorted by highest monthly spending first.
 */
export function calculateCategoryBreakdown(
  subscriptions: ReadonlyArray<Subscription>
): ReadonlyArray<CategorySpendingItem> {
  const buckets = new Map<
    SubscriptionCategory,
    { activeCount: number; monthlyMinorExact: number }
  >();

  for (const category of SUPPORTED_CATEGORIES) {
    buckets.set(category, { activeCount: 0, monthlyMinorExact: 0 });
  }

  let totalMonthlyMinorExact = 0;

  for (const sub of subscriptions) {
    if (sub.status !== 'active') {
      continue;
    }
    if (!isInrCurrency(sub.currency)) {
      continue;
    }

    const category: SubscriptionCategory = buckets.has(sub.category)
      ? sub.category
      : 'other';
    const monthlyExact = calculateMonthlyEquivalent(sub);
    const bucket = buckets.get(category)!;
    bucket.activeCount += 1;
    bucket.monthlyMinorExact += monthlyExact;
    totalMonthlyMinorExact += monthlyExact;
  }

  const canonicalIndex = new Map<SubscriptionCategory, number>(
    SUPPORTED_CATEGORIES.map((cat, idx) => [cat, idx])
  );

  const items: CategorySpendingItem[] = SUPPORTED_CATEGORIES.map((category) => {
    const bucket = buckets.get(category)!;
    const monthlyMinorExact = bucket.monthlyMinorExact;
    const monthlyMinor = Math.round(monthlyMinorExact);
    const annualMinorExact = monthlyMinorExact * 12;
    const annualMinor = Math.round(annualMinorExact);

    const rawPercentage =
      totalMonthlyMinorExact > 0
        ? (monthlyMinorExact / totalMonthlyMinorExact) * 100
        : 0;
    const percentage = Math.max(0, Math.min(100, rawPercentage));
    const percentageRounded = Math.round(percentage * 10) / 10;

    return {
      category,
      label: getCategoryDisplayLabel(category),
      activeCount: bucket.activeCount,
      monthlyMinorExact,
      monthlyMinor,
      annualMinorExact,
      annualMinor,
      formattedMonthly: formatInrFromMinorUnits(monthlyMinorExact, {
        alwaysShowDecimals: true,
      }),
      formattedAnnual: formatInrFromMinorUnits(annualMinorExact, {
        alwaysShowDecimals: true,
      }),
      percentage,
      percentageRounded,
      formattedPercentage: formatSpendingPercentage(percentage),
    };
  });

  // Sort by highest monthly spending first, then activeCount descending, then canonical category order
  items.sort((a, b) => {
    const spendDiff = b.monthlyMinorExact - a.monthlyMinorExact;
    if (Math.abs(spendDiff) > 1e-9) {
      return spendDiff;
    }
    if (b.activeCount !== a.activeCount) {
      return b.activeCount - a.activeCount;
    }
    return (
      (canonicalIndex.get(a.category) ?? 99) -
      (canonicalIndex.get(b.category) ?? 99)
    );
  });

  return items;
}

/**
 * Returns the canonical Subscription Details route for a top subscription item.
 */
export function getTopSubscriptionDetailRoute(subscriptionId: string): string {
  return `/subscription/${subscriptionId.trim()}`;
}

/**
 * Ranks the top `limit` (default 5) active INR subscriptions by normalized monthly equivalent descending.
 * Ensures comparison occurs strictly within the same currency (`INR`).
 */
export function getTopSubscriptions(
  subscriptions: ReadonlyArray<Subscription>,
  limit = 5
): ReadonlyArray<TopSubscriptionItem> {
  if (!Number.isFinite(limit) || limit <= 0) {
    return [];
  }

  const activeInr = subscriptions.filter(
    (sub) => sub.status === 'active' && isInrCurrency(sub.currency)
  );

  const mapped = activeInr.map((sub) => {
    const amountMinor =
      sub.amount_minor ?? sub.amountMinor ?? Math.round((sub.amount ?? 0) * 100);
    const billingInterval = sub.billing_interval ?? sub.billingInterval ?? 1;
    const billingUnit = sub.billing_unit ?? sub.billingUnit ?? 'month';
    const monthlyEquivalentMinorExact = calculateMonthlyEquivalent(sub);
    const annualEquivalentMinorExact = calculateYearlyEquivalent(sub);
    const monthlyEquivalentMinor = Math.round(monthlyEquivalentMinorExact);
    const annualEquivalentMinor = Math.round(annualEquivalentMinorExact);
    const billingFrequencyLabel = formatBillingFrequency(
      billingInterval,
      billingUnit
    );
    const formattedAmount = formatSubscriptionOriginalAmount(
      amountMinor,
      sub.currency
    );

    return {
      subscription: sub,
      id: sub.id,
      name: sub.name,
      category: sub.category,
      categoryLabel: getCategoryDisplayLabel(sub.category),
      currency: sub.currency,
      amountMinor,
      billingInterval,
      billingUnit,
      billingFrequencyLabel,
      formattedOriginalBilling: `${formattedAmount} • ${billingFrequencyLabel}`,
      monthlyEquivalentMinorExact,
      monthlyEquivalentMinor,
      formattedMonthlyEquivalent: formatInrFromMinorUnits(
        monthlyEquivalentMinorExact,
        { alwaysShowDecimals: true }
      ),
      annualEquivalentMinorExact,
      annualEquivalentMinor,
      formattedAnnualEquivalent: formatInrFromMinorUnits(
        annualEquivalentMinorExact,
        { alwaysShowDecimals: true }
      ),
    };
  });

  mapped.sort((a, b) => {
    const diff = b.monthlyEquivalentMinorExact - a.monthlyEquivalentMinorExact;
    if (Math.abs(diff) > 1e-9) {
      return diff;
    }
    if (b.amountMinor !== a.amountMinor) {
      return b.amountMinor - a.amountMinor;
    }
    const nameCmp = a.name.localeCompare(b.name, undefined, {
      sensitivity: 'base',
    });
    if (nameCmp !== 0) {
      return nameCmp;
    }
    return a.id.localeCompare(b.id);
  });

  return mapped.slice(0, Math.floor(limit)).map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

/**
 * Computes the complete Spending Insights summary for the Insights screen.
 */
export function calculateSpendingInsights(
  subscriptions: ReadonlyArray<Subscription>,
  options: {
    referenceDate?: string;
    topLimit?: number;
  } = {}
): SpendingInsightsSummary {
  const referenceDate = options.referenceDate ?? getTodayCalendarDateString();
  parseCalendarDateStrict(referenceDate, 'referenceDate');
  const topLimit = options.topLimit ?? 5;

  const billingSummary = getBillingSummary(subscriptions, referenceDate);

  let pausedSubscriptionCount = 0;
  let archivedSubscriptionCount = 0;
  for (const sub of subscriptions) {
    if (sub.status === 'paused') {
      pausedSubscriptionCount += 1;
    } else if (sub.status === 'archived') {
      archivedSubscriptionCount += 1;
    }
  }

  const activeInrCount = billingSummary.activeInrSubscriptionCount;
  const averageMonthlyMinorExact =
    activeInrCount > 0
      ? billingSummary.monthlyEquivalentMinorExact / activeInrCount
      : 0;
  const averageMonthlyMinor = Math.round(averageMonthlyMinorExact);

  const overview: SpendingInsightsOverview = {
    currency: APP_CONFIG.defaultCurrency,
    monthlyEquivalentMinorExact: billingSummary.monthlyEquivalentMinorExact,
    monthlyEquivalentMinor: billingSummary.monthlyEquivalentMinor,
    formattedMonthlyEquivalent: billingSummary.formattedMonthlyEquivalent,
    annualEquivalentMinorExact: billingSummary.annualEquivalentMinorExact,
    annualEquivalentMinor: billingSummary.annualEquivalentMinor,
    formattedAnnualEquivalent: billingSummary.formattedAnnualEquivalent,
    averageMonthlyMinorExact,
    averageMonthlyMinor,
    formattedAverageMonthlyEquivalent: formatInrFromMinorUnits(
      averageMonthlyMinorExact,
      { alwaysShowDecimals: true }
    ),
    activeSubscriptionCount: billingSummary.activeSubscriptionCount,
    activeInrSubscriptionCount: activeInrCount,
    pausedSubscriptionCount,
    archivedSubscriptionCount,
    totalSubscriptionCount: subscriptions.length,
    excludedNonInrCount: billingSummary.excludedNonInrCount,
    excludedCurrencies: billingSummary.excludedCurrencies,
    currencyExclusionNote: billingSummary.currencyExclusionNote,
  };

  const categoryBreakdown = calculateCategoryBreakdown(subscriptions);
  const activeCategories = categoryBreakdown.filter(
    (item) => item.activeCount > 0
  );

  const next30DaysForecast = getNext30DaysSpending(subscriptions, referenceDate);
  const next90DaysForecast = getNext90DaysSpending(subscriptions, referenceDate);
  const topSubscriptions = getTopSubscriptions(subscriptions, topLimit);

  return {
    referenceDate,
    hasAnySubscriptions: subscriptions.length > 0,
    hasActiveSubscriptions: billingSummary.activeSubscriptionCount > 0,
    hasActiveInrSubscriptions: activeInrCount > 0,
    overview,
    categoryBreakdown,
    activeCategories,
    next30DaysForecast,
    next90DaysForecast,
    forecastDisclaimer: FORECAST_DISCLAIMER_NOTE,
    topSubscriptions,
  };
}
