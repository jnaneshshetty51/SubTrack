import {
  APP_CONFIG,
  BILLING_CYCLE_OPTIONS,
  CATEGORY_OPTIONS,
  REMINDER_OPTIONS,
} from '../constants/app';
import {
  calculateMonthlyEquivalentMinorExact,
  calculateTotalMonthlySpending,
  WEEKS_PER_MONTH_FACTOR,
} from '../services/billing';
import {
  BillingCycle,
  BillingUnit,
  CurrencyCode,
  ReminderPreference,
  SpendingSummary,
  Subscription,
  SubscriptionCategory,
} from '../types';
import { formatLocalCalendarDate } from './dates';
import { minorUnitsToMajorAmount } from './validation';

function formatIndianGrouping(integerString: string): string {
  const clean = integerString.replace(/^0+(?=\d)/, '');
  if (clean.length <= 3) {
    return clean;
  }
  const lastThree = clean.slice(-3);
  const leading = clean.slice(0, -3);
  const groupedLeading = leading.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedLeading},${lastThree}`;
}

/**
 * Formats a major numeric amount into Indian Rupee currency display (e.g. ₹1,24,999.00).
 */
export function formatCurrency(
  amount: number,
  _currency: CurrencyCode = APP_CONFIG.defaultCurrency,
  alwaysShowDecimals = false
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const isNegative = safeAmount < 0;
  const roundedPaise = Math.round(Math.abs(safeAmount) * 100);
  const rupees = Math.floor(roundedPaise / 100);
  const paise = roundedPaise % 100;

  const groupedRupees = formatIndianGrouping(String(rupees));
  const showDecimals = alwaysShowDecimals || paise !== 0;
  const decimalPart = showDecimals ? `.${String(paise).padStart(2, '0')}` : '';

  return `${isNegative ? '-' : ''}${APP_CONFIG.currencySymbol}${groupedRupees}${decimalPart}`;
}

/**
 * Formats integer minor units (paise) into INR currency display (e.g. 12499900 -> ₹1,24,999.00).
 */
export function formatMinorCurrency(
  amountMinor: number,
  currency: CurrencyCode = APP_CONFIG.defaultCurrency,
  alwaysShowDecimals = true
): string {
  return formatCurrency(
    minorUnitsToMajorAmount(Math.round(amountMinor)),
    currency,
    alwaysShowDecimals
  );
}

export function billingCycleToIntervalAndUnit(cycle: BillingCycle): {
  billingInterval: number;
  billingUnit: BillingUnit;
} {
  const found = BILLING_CYCLE_OPTIONS.find((item) => item.value === cycle);
  if (found) {
    return {
      billingInterval: found.billingInterval,
      billingUnit: found.billingUnit,
    };
  }
  return { billingInterval: 1, billingUnit: 'month' };
}

export function intervalAndUnitToBillingCycle(
  billingInterval: number,
  billingUnit: BillingUnit
): BillingCycle {
  if (billingUnit === 'week' && billingInterval === 1) {
    return 'weekly';
  }
  if (billingUnit === 'month' && billingInterval === 1) {
    return 'monthly';
  }
  if (billingUnit === 'month' && billingInterval === 3) {
    return 'quarterly';
  }
  if (billingUnit === 'year' && billingInterval === 1) {
    return 'yearly';
  }
  return 'custom';
}

export function reminderPreferenceToDays(preference: ReminderPreference): number {
  const found = REMINDER_OPTIONS.find((item) => item.value === preference);
  return found ? found.days : 3;
}

export function daysToReminderPreference(days: number): ReminderPreference {
  if (days <= 0) {
    return 'none';
  }
  if (days === 1) {
    return '1_day';
  }
  if (days >= 7) {
    return '7_days';
  }
  return '3_days';
}

export function formatBillingCycle(
  cycle: BillingCycle,
  billingInterval?: number,
  billingUnit?: BillingUnit
): string {
  if (billingInterval && billingUnit) {
    if (billingInterval === 1) {
      return `Every ${billingUnit}`;
    }
    if (billingInterval === 3 && billingUnit === 'month') {
      return 'Quarterly (Every 3 months)';
    }
    return `Every ${billingInterval} ${billingUnit}s`;
  }
  const found = BILLING_CYCLE_OPTIONS.find((item) => item.value === cycle);
  return found ? found.label : 'Monthly';
}

export function formatBillingCycleShort(
  cycle: BillingCycle,
  billingInterval?: number,
  billingUnit?: BillingUnit
): string {
  if (billingInterval && billingUnit && billingInterval > 1) {
    if (billingInterval === 3 && billingUnit === 'month') {
      return '/qtr';
    }
    return `/${billingInterval}${billingUnit.charAt(0)}`;
  }
  const found = BILLING_CYCLE_OPTIONS.find((item) => item.value === cycle);
  return found ? found.shortLabel : '/mo';
}

export function formatCategoryLabel(category: SubscriptionCategory): string {
  const found = CATEGORY_OPTIONS.find((item) => item.value === category);
  return found ? found.label : 'Other';
}

export function formatReminderLabel(
  reminder: ReminderPreference,
  reminderDays?: number
): string {
  if (typeof reminderDays === 'number') {
    if (reminderDays === 0) {
      return 'On renewal day';
    }
    if (reminderDays === 1) {
      return '1 day before';
    }
    return `${reminderDays} days before`;
  }
  const found = REMINDER_OPTIONS.find((item) => item.value === reminder);
  return found ? found.label : 'On renewal day';
}

export function formatRenewalDate(dateString: string): string {
  if (!dateString || !dateString.trim()) {
    return 'Not set';
  }
  return formatLocalCalendarDate(dateString.trim());
}

/**
 * Converts a subscription amount to its normalized monthly equivalent without premature rounding:
 * - Weekly:  amount * (365.2425 / 7 / 12) / billingInterval
 * - Monthly: amount / billingInterval
 * - Yearly:  amount / (12 * billingInterval)
 */
export function normalizeToMonthlyAmount(
  amount: number,
  cycle: BillingCycle,
  billingInterval?: number,
  billingUnit?: BillingUnit
): number {
  if (!Number.isFinite(amount) || amount <= 0) {
    return 0;
  }
  if (billingInterval && billingUnit && billingInterval > 0) {
    return calculateMonthlyEquivalentMinorExact(
      amount,
      billingInterval,
      billingUnit
    );
  }
  switch (cycle) {
    case 'weekly':
      return amount * WEEKS_PER_MONTH_FACTOR;
    case 'monthly':
    case 'custom':
      return amount;
    case 'quarterly':
      return amount / 3;
    case 'yearly':
      return amount / 12;
  }
}

/**
 * Computes spending summary metrics from a list of subscriptions using the centralized billing engine.
 */
export function calculateSpendingSummary(
  subscriptions: ReadonlyArray<Subscription>
): SpendingSummary {
  const activeSubscriptions = subscriptions.filter((sub) => sub.status === 'active');
  const monthlyExactMinor = calculateTotalMonthlySpending(subscriptions);
  const annualExactMinor = monthlyExactMinor * 12;
  const monthlyTotalMinor = Math.round(monthlyExactMinor);
  const annualProjectedMinor = Math.round(annualExactMinor);

  return {
    monthlyTotalMinor,
    annualProjectedMinor,
    monthlyTotal: minorUnitsToMajorAmount(monthlyTotalMinor),
    annualProjected: minorUnitsToMajorAmount(annualProjectedMinor),
    activeCount: activeSubscriptions.length,
    upcomingRenewalCount: activeSubscriptions.length,
    currency: APP_CONFIG.defaultCurrency,
  };
}
