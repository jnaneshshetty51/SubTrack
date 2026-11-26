import {
  Subscription,
  SubscriptionCategory,
  SubscriptionStatus,
} from '../types';
import { getTodayCalendarDateString } from '../utils/dates';
import { isValidOptionalUrl } from '../utils/validation';
import { calculateMonthlyEquivalentMinorExact } from './billing';

export type SubscriptionStatusFilter = 'all' | SubscriptionStatus;
export type SubscriptionCategoryFilter = 'all' | SubscriptionCategory;

export type SubscriptionSortOption =
  | 'renewal_asc'
  | 'renewal_desc'
  | 'price_desc'
  | 'price_asc'
  | 'name_asc'
  | 'recently_added';

export const SUBSCRIPTION_SORT_OPTIONS: ReadonlyArray<{
  label: string;
  shortLabel: string;
  value: SubscriptionSortOption;
}> = [
  {
    label: 'Renewal date: Soonest first',
    shortLabel: 'Soonest first',
    value: 'renewal_asc',
  },
  {
    label: 'Renewal date: Latest first',
    shortLabel: 'Latest first',
    value: 'renewal_desc',
  },
  {
    label: 'Price: High to low',
    shortLabel: 'Price: High–Low',
    value: 'price_desc',
  },
  {
    label: 'Price: Low to high',
    shortLabel: 'Price: Low–High',
    value: 'price_asc',
  },
  {
    label: 'Name: A–Z',
    shortLabel: 'Name: A–Z',
    value: 'name_asc',
  },
  {
    label: 'Recently added',
    shortLabel: 'Recently added',
    value: 'recently_added',
  },
] as const;

export const DELETE_SUBSCRIPTION_DIALOG_CONFIG = {
  title: 'Delete subscription?',
  message:
    'This will permanently remove this subscription and its saved details. This action cannot be undone.',
  cancelLabel: 'Cancel',
  confirmLabel: 'Delete',
} as const;

export const PAUSE_SUBSCRIPTION_EXPLANATION =
  'Pausing in SubTicker excludes this subscription from active spending totals and upcoming renewals. It does not automatically cancel your subscription with the service provider.';

export interface StatusFilterCounts {
  all: number;
  active: number;
  paused: number;
  archived: number;
}

export interface SubscriptionQueryParams {
  searchQuery?: string;
  status?: SubscriptionStatusFilter;
  category?: SubscriptionCategoryFilter;
  sortBy?: SubscriptionSortOption;
}

export interface SubscriptionQueryResult {
  items: ReadonlyArray<Subscription>;
  counts: StatusFilterCounts;
  hasActiveFilters: boolean;
  hasMixedCurrencies: boolean;
}

/**
 * Computes counts for All, Active, Paused, and Archived filter segments.
 */
export function calculateStatusFilterCounts(
  subscriptions: ReadonlyArray<Subscription>
): StatusFilterCounts {
  let active = 0;
  let paused = 0;
  let archived = 0;

  for (const sub of subscriptions) {
    if (sub.status === 'active') {
      active += 1;
    } else if (sub.status === 'paused') {
      paused += 1;
    } else if (sub.status === 'archived') {
      archived += 1;
    }
  }

  return {
    all: subscriptions.length,
    active,
    paused,
    archived,
  };
}

/**
 * Filters subscriptions in memory by name (case-insensitive, trimmed, Unicode-safe),
 * status, and category.
 */
export function filterSubscriptions(
  subscriptions: ReadonlyArray<Subscription>,
  params: {
    searchQuery?: string;
    status?: SubscriptionStatusFilter;
    category?: SubscriptionCategoryFilter;
  } = {}
): Subscription[] {
  const { searchQuery = '', status = 'all', category = 'all' } = params;
  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();

  return subscriptions.filter((sub) => {
    if (status !== 'all' && sub.status !== status) {
      return false;
    }
    if (category !== 'all' && sub.category !== category) {
      return false;
    }
    if (normalizedQuery.length > 0) {
      const normalizedName = sub.name.toLocaleLowerCase();
      if (!normalizedName.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });
}

function getNormalizedMonthlyMinor(sub: Subscription): number {
  const amountMinor =
    sub.amount_minor ?? sub.amountMinor ?? Math.round((sub.amount ?? 0) * 100);
  const interval = sub.billing_interval ?? sub.billingInterval ?? 1;
  const unit = sub.billing_unit ?? sub.billingUnit ?? 'month';
  return calculateMonthlyEquivalentMinorExact(amountMinor, interval, unit);
}

function getCurrencySortRank(currency: string): number {
  return currency.toUpperCase() === 'INR' ? 0 : 1;
}

/**
 * Sorts subscriptions according to the selected sort option.
 * - Price sorting uses normalized monthly equivalent amounts so mixed billing cycles compare fairly.
 * - If mixed currencies exist during price sorting, INR subscriptions are ordered first and
 *   non-INR subscriptions are grouped separately by currency code so cross-currency amounts
 *   are never treated as directly comparable.
 */
export function sortSubscriptions(
  subscriptions: ReadonlyArray<Subscription>,
  sortBy: SubscriptionSortOption = 'renewal_asc'
): Subscription[] {
  const copy = [...subscriptions];

  copy.sort((a, b) => {
    switch (sortBy) {
      case 'renewal_asc': {
        const dateA = a.next_renewal_date ?? a.nextRenewalDate;
        const dateB = b.next_renewal_date ?? b.nextRenewalDate;
        const cmp = dateA.localeCompare(dateB);
        if (cmp !== 0) {
          return cmp;
        }
        const nameCmp = a.name.localeCompare(b.name, undefined, {
          sensitivity: 'base',
        });
        return nameCmp !== 0 ? nameCmp : a.id.localeCompare(b.id);
      }

      case 'renewal_desc': {
        const dateA = a.next_renewal_date ?? a.nextRenewalDate;
        const dateB = b.next_renewal_date ?? b.nextRenewalDate;
        const cmp = dateB.localeCompare(dateA);
        if (cmp !== 0) {
          return cmp;
        }
        const nameCmp = a.name.localeCompare(b.name, undefined, {
          sensitivity: 'base',
        });
        return nameCmp !== 0 ? nameCmp : a.id.localeCompare(b.id);
      }

      case 'price_desc': {
        const currA = (a.currency ?? 'INR').toUpperCase();
        const currB = (b.currency ?? 'INR').toUpperCase();
        if (currA !== currB) {
          const rankDiff = getCurrencySortRank(currA) - getCurrencySortRank(currB);
          return rankDiff !== 0 ? rankDiff : currA.localeCompare(currB);
        }
        const monthlyDiff = getNormalizedMonthlyMinor(b) - getNormalizedMonthlyMinor(a);
        if (Math.abs(monthlyDiff) > 1e-6) {
          return monthlyDiff > 0 ? 1 : -1;
        }
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      }

      case 'price_asc': {
        const currA = (a.currency ?? 'INR').toUpperCase();
        const currB = (b.currency ?? 'INR').toUpperCase();
        if (currA !== currB) {
          const rankDiff = getCurrencySortRank(currA) - getCurrencySortRank(currB);
          return rankDiff !== 0 ? rankDiff : currA.localeCompare(currB);
        }
        const monthlyDiff = getNormalizedMonthlyMinor(a) - getNormalizedMonthlyMinor(b);
        if (Math.abs(monthlyDiff) > 1e-6) {
          return monthlyDiff > 0 ? 1 : -1;
        }
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      }

      case 'name_asc': {
        const nameCmp = a.name.localeCompare(b.name, undefined, {
          sensitivity: 'base',
        });
        if (nameCmp !== 0) {
          return nameCmp;
        }
        return a.id.localeCompare(b.id);
      }

      case 'recently_added': {
        const createdA = a.created_at ?? a.createdAt ?? '';
        const createdB = b.created_at ?? b.createdAt ?? '';
        const cmp = createdB.localeCompare(createdA);
        if (cmp !== 0) {
          return cmp;
        }
        return a.id.localeCompare(b.id);
      }
    }
  });

  return copy;
}

/**
 * Combined query pipeline for the Subscriptions screen.
 */
export function queryAndSortSubscriptions(
  subscriptions: ReadonlyArray<Subscription>,
  params: SubscriptionQueryParams = {}
): SubscriptionQueryResult {
  const {
    searchQuery = '',
    status = 'all',
    category = 'all',
    sortBy = 'renewal_asc',
  } = params;

  const counts = calculateStatusFilterCounts(subscriptions);
  const filtered = filterSubscriptions(subscriptions, {
    searchQuery,
    status,
    category,
  });
  const sorted = sortSubscriptions(filtered, sortBy);

  const currencies = new Set(sorted.map((s) => (s.currency ?? 'INR').toUpperCase()));
  const hasActiveFilters =
    searchQuery.trim().length > 0 || status !== 'all' || category !== 'all';

  return {
    items: sorted,
    counts,
    hasActiveFilters,
    hasMixedCurrencies: currencies.size > 1,
  };
}

/**
 * Evaluates whether a subscription being resumed or restored to active has an outdated
 * renewal date in the past that should be reviewed by the user.
 */
export function evaluateOutdatedRenewalDateForResume(
  subscription: Pick<Subscription, 'next_renewal_date' | 'nextRenewalDate'>,
  todayDateStr: string = getTodayCalendarDateString()
): {
  requiresReview: boolean;
  storedRenewalDate: string;
  promptTitle: string;
  promptMessage: string;
} {
  const storedRenewalDate =
    subscription.next_renewal_date ?? subscription.nextRenewalDate;
  const requiresReview = storedRenewalDate < todayDateStr;

  return {
    requiresReview,
    storedRenewalDate,
    promptTitle: 'Review renewal date',
    promptMessage: requiresReview
      ? `The stored renewal date (${storedRenewalDate}) is in the past. Would you like to update the renewal date before resuming active tracking?`
      : '',
  };
}

/**
 * Validates and normalizes a cancellation URL before opening it in the system browser.
 */
export function validateSafeCancellationUrl(url: string | null | undefined): {
  isValid: boolean;
  normalizedUrl: string | null;
} {
  if (!url || typeof url !== 'string') {
    return { isValid: false, normalizedUrl: null };
  }
  const trimmed = url.trim();
  if (!trimmed || !isValidOptionalUrl(trimmed)) {
    return { isValid: false, normalizedUrl: null };
  }
  return { isValid: true, normalizedUrl: trimmed };
}
