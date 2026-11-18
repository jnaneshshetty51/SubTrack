import { CurrencyCode, Subscription } from './subscription';

export type SubscriptionLifecycleDisplayStatus =
  | 'due_today'
  | 'upcoming'
  | 'overdue'
  | 'paused'
  | 'archived';

export interface RenewalEvaluationDetail {
  /** Stored `next_renewal_date` on the subscription record (`YYYY-MM-DD`) */
  storedRenewalDate: string;
  /** Formatted stored renewal date (e.g. "25 Nov 2026") */
  formattedStoredDate: string;
  /** Recurrence anchor date (`billing_anchor_date ?? next_renewal_date`) */
  anchorDate: string;
  /** Next projected renewal date on or after `referenceDate` (`YYYY-MM-DD`) */
  projectedRenewalDate: string;
  /** Formatted projected renewal date (e.g. "25 Dec 2026") */
  formattedProjectedDate: string;
  /** Signed calendar days from `referenceDate` to `storedRenewalDate` (<0 overdue, 0 today, >0 future) */
  daysUntilStoredRenewal: number;
  /** Alias for `daysUntilStoredRenewal` for UI component compatibility */
  daysRemaining: number;
  /** Number of days overdue (0 if not overdue) */
  daysOverdue: number;
  /** Calendar days from `referenceDate` to `projectedRenewalDate` (>= 0) */
  daysUntilProjectedRenewal: number;
  /** True when `status === 'active'` and `storedRenewalDate < referenceDate` */
  isOverdue: boolean;
  /** True when `status === 'active'` and `storedRenewalDate === referenceDate` */
  isDueToday: boolean;
  /** Unified status distinguishing due_today, upcoming, overdue, paused, and archived */
  lifecycleStatus: SubscriptionLifecycleDisplayStatus;
  /** Legacy urgency status (`'overdue' | 'due_today' | 'upcoming'`) */
  status: 'overdue' | 'due_today' | 'upcoming';
  /** Short badge label (e.g. "Due today", "In 5 days", "Overdue (3 days ago)") */
  statusLabel: string;
  /** Explicit user-facing explanation when a renewal is overdue (e.g. "Renewal date was 3 days ago.") */
  overdueExplanation: string | null;
  /** Explicit user-facing projection note (e.g. "Next projected renewal: 25 Dec 2026") */
  projectedRenewalNote: string | null;
  /** Alias for `storedRenewalDate` */
  dateString: string;
  /** Alias for `formattedStoredDate` */
  formattedDate: string;
}

export interface ForecastOccurrence {
  subscriptionId: string;
  subscriptionName: string;
  occurrenceDate: string;
  formattedOccurrenceDate: string;
  amountMinor: number;
  formattedAmount: string;
  currency: CurrencyCode;
  isProjectedFromOverdue: boolean;
}

export interface SpendingForecastResult {
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  /** Sum of scheduled INR occurrences falling within `[startDate, endDate]` in minor units (paise) */
  projectedTotalMinor: number;
  /** Formatted INR total for scheduled occurrences within `[startDate, endDate]` */
  formattedProjectedTotal: string;
  /** Number of scheduled renewal occurrences within `[startDate, endDate]` */
  occurrenceCount: number;
  /** Chronologically ordered renewal occurrences within `[startDate, endDate]` */
  occurrences: ReadonlyArray<ForecastOccurrence>;
  /** Sum of unresolved past-due amounts (stored `next_renewal_date < startDate`) in minor units */
  unresolvedOverdueMinor: number;
  /** Formatted INR total for unresolved past-due subscriptions */
  formattedUnresolvedOverdue: string;
  /** Count of active INR subscriptions that have an unresolved overdue renewal date */
  unresolvedOverdueCount: number;
  /** Count of active non-INR subscriptions excluded from INR forecast totals */
  excludedNonInrCount: number;
}

export interface UpcomingRenewalSummaryItem {
  subscription: Subscription;
  renewal: RenewalEvaluationDetail;
  formattedOriginalAmount: string;
  formattedFrequency: string;
  monthlyEquivalentMinorExact: number;
  yearlyEquivalentMinorExact: number;
  formattedMonthlyEquivalent: string;
  formattedYearlyEquivalent: string;
}

export interface BillingSummary {
  referenceDate: string;
  currency: CurrencyCode;
  activeSubscriptionCount: number;
  activeInrSubscriptionCount: number;
  totalSubscriptionCount: number;
  overdueRenewalCount: number;
  /** Exact unrounded monthly equivalent in minor units (paise) */
  monthlyEquivalentMinorExact: number;
  /** Exact unrounded annual equivalent in minor units (paise) */
  annualEquivalentMinorExact: number;
  /** Rounded monthly equivalent in minor units (paise) */
  monthlyEquivalentMinor: number;
  /** Rounded annual equivalent in minor units (paise) */
  annualEquivalentMinor: number;
  /** Formatted monthly equivalent (e.g. "₹1,247.00") */
  formattedMonthlyEquivalent: string;
  /** Formatted annual equivalent (e.g. "₹14,964.00") */
  formattedAnnualEquivalent: string;
  nextUpcomingRenewal: UpcomingRenewalSummaryItem | null;
  upcomingRenewalList: ReadonlyArray<UpcomingRenewalSummaryItem>;
  next30DaysForecast: SpendingForecastResult;
  next90DaysForecast: SpendingForecastResult;
  excludedNonInrCount: number;
  excludedCurrencies: ReadonlyArray<string>;
  currencyExclusionNote: string | null;
}
