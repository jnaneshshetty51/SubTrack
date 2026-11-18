export type CurrencyCode = 'INR';

/**
 * Canonical billing units stored in SQLite (`subscriptions.billing_unit`)
 */
export type BillingUnit = 'week' | 'month' | 'year';

/**
 * UI billing cycle preset (including `'custom'` for arbitrary interval + unit)
 */
export type BillingCycle = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

export type SubscriptionStatus = 'active' | 'paused' | 'archived';

/**
 * Stable lowercase category identifiers stored in SQLite (`subscriptions.category`)
 */
export type SubscriptionCategory =
  | 'entertainment'
  | 'music'
  | 'productivity'
  | 'cloud_storage'
  | 'education'
  | 'fitness'
  | 'shopping'
  | 'utilities'
  | 'other';

export type ReminderPreference = 'none' | '1_day' | '3_days' | '7_days';

export type ReminderDaysOption = 0 | 1 | 3 | 7;

export interface SubscriptionFilter {
  status?: SubscriptionStatus | 'all';
  category?: SubscriptionCategory | 'all';
  searchQuery?: string;
}

/**
 * Raw SQLite row structure for `subscriptions` table
 */
export interface SubscriptionRow {
  id: string;
  name: string;
  amount_minor: number;
  currency: CurrencyCode;
  category: SubscriptionCategory;
  billing_interval: number;
  billing_unit: BillingUnit;
  next_renewal_date: string;
  billing_anchor_date?: string | null;
  status: SubscriptionStatus;
  reminder_days: number;
  cancellation_notes: string | null;
  cancellation_url: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Application domain model for a subscription record.
 */
export interface Subscription extends SubscriptionRow {
  amountMinor: number;
  /** Major currency amount (e.g. 649.00 for 64900 paise) for UI display */
  amount: number;
  billingInterval: number;
  billingUnit: BillingUnit;
  billingCycle: BillingCycle;
  nextRenewalDate: string;
  billingAnchorDate?: string | null;
  reminderDays: number;
  reminderPreference: ReminderPreference;
  cancellationNotes: string | null;
  cancellationUrl: string | null;
  createdAt: string;
  updatedAt: string;
  /** Marks clearly labeled sample/preview items when preview mode is toggled */
  isPreview?: boolean;
}

export interface CreateSubscriptionInput {
  id?: string;
  name: string;
  /** Integer minor units (e.g. paise: 64900 for ₹649.00) */
  amountMinor?: number;
  amount_minor?: number;
  /** Optional major unit amount (e.g. 649 or "649.00"), validated & converted to integer minor units if amountMinor is omitted */
  amount?: number | string;
  currency?: CurrencyCode;
  category: SubscriptionCategory;
  billingInterval?: number;
  billing_interval?: number;
  billingUnit: BillingUnit;
  billing_unit?: BillingUnit;
  nextRenewalDate?: string;
  next_renewal_date?: string;
  billingAnchorDate?: string | null;
  billing_anchor_date?: string | null;
  status?: SubscriptionStatus;
  reminderDays?: number;
  reminder_days?: number;
  cancellationNotes?: string | null;
  cancellation_notes?: string | null;
  cancellationUrl?: string | null;
  cancellation_url?: string | null;
}

export interface UpdateSubscriptionInput {
  name?: string;
  amountMinor?: number;
  amount_minor?: number;
  amount?: number | string;
  currency?: CurrencyCode;
  category?: SubscriptionCategory;
  billingInterval?: number;
  billing_interval?: number;
  billingUnit?: BillingUnit;
  billing_unit?: BillingUnit;
  nextRenewalDate?: string;
  next_renewal_date?: string;
  billingAnchorDate?: string | null;
  billing_anchor_date?: string | null;
  status?: SubscriptionStatus;
  reminderDays?: number;
  reminder_days?: number;
  /** Pass null or '' to explicitly clear; omit (undefined) to preserve existing value */
  cancellationNotes?: string | null;
  cancellation_notes?: string | null;
  /** Pass null or '' to explicitly clear; omit (undefined) to preserve existing value */
  cancellationUrl?: string | null;
  cancellation_url?: string | null;
}

export interface NotificationJobRow {
  id: string;
  subscription_id: string;
  occurrence_date: string;
  notification_id: string;
  scheduled_at: string;
}

export interface NotificationJob extends NotificationJobRow {
  subscriptionId: string;
  occurrenceDate: string;
  notificationId: string;
  scheduledAt: string;
}

export interface CreateNotificationJobInput {
  id?: string;
  subscriptionId: string;
  occurrenceDate: string;
  notificationId: string;
  scheduledAt?: string;
}

export interface SubscriptionFormValues {
  name: string;
  amount: string;
  billingCycle: BillingCycle;
  customInterval: string;
  customUnit: BillingUnit;
  nextRenewalDate: string;
  category: SubscriptionCategory;
  reminderDays: number;
  reminderPreference: ReminderPreference;
  cancellationNotes: string;
  cancellationUrl: string;
}

export type SubscriptionFormField =
  | 'name'
  | 'amount'
  | 'billingCycle'
  | 'customInterval'
  | 'customUnit'
  | 'nextRenewalDate'
  | 'category'
  | 'reminderDays'
  | 'cancellationNotes'
  | 'cancellationUrl';

export type SubscriptionFormErrors = Partial<Record<SubscriptionFormField, string>>;

export interface SpendingSummary {
  monthlyTotalMinor: number;
  annualProjectedMinor: number;
  monthlyTotal: number;
  annualProjected: number;
  activeCount: number;
  upcomingRenewalCount: number;
  currency: CurrencyCode;
}
