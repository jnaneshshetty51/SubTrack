import {
  BillingCycle,
  BillingUnit,
  CurrencyCode,
  ReminderPreference,
  Subscription,
  SubscriptionCategory,
  SubscriptionStatus,
} from '../types';

export const APP_CONFIG = {
  name: 'SubTicker',
  version: '1.0.0',
  phase: 'Phase 9 — Production Readiness Audit, Testing & UI/UX Polish',
  defaultCurrency: 'INR' as CurrencyCode,
  currencySymbol: '₹',
  minorUnitsPerMajor: 100,
  appearance: 'Light',
} as const;

export interface LegalAndSupportConfig {
  privacyPolicyUrl: string | null;
  supportEmail: string | null;
  supportUrl: string | null;
  isReleaseReady: boolean;
  releaseBlockerNotice: string;
  offlinePrivacySummary: string;
  openSourceLicensesSummary: ReadonlyArray<{
    name: string;
    license: string;
    purpose: string;
  }>;
}

/**
 * Typed store-compliance configuration for Privacy Policy, Support, and Open-Source Licenses.
 * External production URLs/emails are intentionally `null` until configured by the publisher
 * and are explicitly flagged as release blockers rather than inventing fake URLs or emails.
 */
export const LEGAL_AND_SUPPORT_CONFIG: LegalAndSupportConfig = {
  privacyPolicyUrl: null,
  supportEmail: null,
  supportUrl: null,
  isReleaseReady: false,
  releaseBlockerNotice:
    'Release Blocker: Configure production privacyPolicyUrl and supportEmail/supportUrl in src/constants/app.ts before Play Store / App Store submission.',
  offlinePrivacySummary:
    'SubTicker is 100% offline-first. Your subscriptions, billing schedules, notes, and reminder preferences are stored exclusively in a local SQLite database on your device. SubTicker does not create user accounts, connect to external servers, or collect analytics or telemetry. Data only leaves your device when you explicitly export and share a CSV file.',
  openSourceLicensesSummary: [
    {
      name: 'Expo SDK & React Native',
      license: 'MIT',
      purpose: 'Cross-platform mobile runtime, SQLite storage, local notifications, file system, and native sharing',
    },
    {
      name: 'Expo Router & React Navigation',
      license: 'MIT',
      purpose: 'File-based navigation and modal routing',
    },
    {
      name: 'Lucide React Native',
      license: 'ISC',
      purpose: 'Vector iconography',
    },
    {
      name: 'React Native Community DateTimePicker',
      license: 'MIT',
      purpose: 'Native calendar date selection',
    },
  ],
};

export const DELETE_ALL_DATA_CONFIRMATION_DIALOG = {
  title: 'Delete all local data?',
  message:
    'This will permanently delete all subscriptions, reminders, and local app data from this device. This action cannot be undone.',
  cancelLabel: 'Cancel',
  confirmLabel: 'Delete all data',
} as const;

export const MAX_SUBSCRIPTION_NAME_LENGTH = 80;
export const MAX_CANCELLATION_NOTES_LENGTH = 2000;
export const MAX_BILLING_INTERVAL = 999;

export const SUPPORTED_CURRENCIES: ReadonlyArray<CurrencyCode> = ['INR'] as const;

export const SUPPORTED_BILLING_UNITS: ReadonlyArray<BillingUnit> = [
  'week',
  'month',
  'year',
] as const;

export const CUSTOM_BILLING_UNIT_OPTIONS: ReadonlyArray<{
  label: string;
  singularLabel: string;
  value: BillingUnit;
}> = [
  { label: 'Weeks', singularLabel: 'week', value: 'week' },
  { label: 'Months', singularLabel: 'month', value: 'month' },
  { label: 'Years', singularLabel: 'year', value: 'year' },
] as const;

export const SUPPORTED_STATUSES: ReadonlyArray<SubscriptionStatus> = [
  'active',
  'paused',
  'archived',
] as const;

export const SUPPORTED_CATEGORIES: ReadonlyArray<SubscriptionCategory> = [
  'entertainment',
  'music',
  'productivity',
  'cloud_storage',
  'education',
  'fitness',
  'shopping',
  'utilities',
  'other',
] as const;

export const BILLING_CYCLE_OPTIONS: ReadonlyArray<{
  label: string;
  shortLabel: string;
  value: BillingCycle;
  billingInterval: number;
  billingUnit: BillingUnit;
}> = [
  {
    label: 'Weekly',
    shortLabel: '/wk',
    value: 'weekly',
    billingInterval: 1,
    billingUnit: 'week',
  },
  {
    label: 'Monthly',
    shortLabel: '/mo',
    value: 'monthly',
    billingInterval: 1,
    billingUnit: 'month',
  },
  {
    label: 'Quarterly',
    shortLabel: '/qtr',
    value: 'quarterly',
    billingInterval: 3,
    billingUnit: 'month',
  },
  {
    label: 'Yearly',
    shortLabel: '/yr',
    value: 'yearly',
    billingInterval: 1,
    billingUnit: 'year',
  },
  {
    label: 'Custom interval',
    shortLabel: '/custom',
    value: 'custom',
    billingInterval: 1,
    billingUnit: 'month',
  },
] as const;

export const SUBSCRIPTION_STATUS_FILTERS: ReadonlyArray<{
  label: string;
  value: SubscriptionStatus;
}> = [
  { label: 'Active', value: 'active' },
  { label: 'Paused', value: 'paused' },
  { label: 'Archived', value: 'archived' },
] as const;

export const CATEGORY_OPTIONS: ReadonlyArray<{
  label: string;
  value: SubscriptionCategory;
}> = [
  { label: 'Entertainment', value: 'entertainment' },
  { label: 'Music', value: 'music' },
  { label: 'Productivity', value: 'productivity' },
  { label: 'Cloud Storage', value: 'cloud_storage' },
  { label: 'Education', value: 'education' },
  { label: 'Fitness', value: 'fitness' },
  { label: 'Shopping', value: 'shopping' },
  { label: 'Utilities', value: 'utilities' },
  { label: 'Other', value: 'other' },
] as const;

export const REMINDER_OPTIONS: ReadonlyArray<{
  label: string;
  value: ReminderPreference;
  days: number;
}> = [
  { label: 'On renewal day', value: 'none', days: 0 },
  { label: '1 day before', value: '1_day', days: 1 },
  { label: '3 days before', value: '3_days', days: 3 },
  { label: '7 days before', value: '7_days', days: 7 },
] as const;

/**
 * Clearly labeled design system preview items.
 * Never persisted into the production SQLite database.
 */
export const PREVIEW_SAMPLE_SUBSCRIPTIONS: ReadonlyArray<Subscription> = [
  {
    id: 'preview-sample-1',
    name: '[Preview Sample] Streaming Plan',
    amount_minor: 64900,
    amountMinor: 64900,
    amount: 649,
    currency: 'INR',
    category: 'entertainment',
    billing_interval: 1,
    billingInterval: 1,
    billing_unit: 'month',
    billingUnit: 'month',
    billingCycle: 'monthly',
    next_renewal_date: '2026-12-01',
    nextRenewalDate: '2026-12-01',
    status: 'active',
    reminder_days: 3,
    reminderDays: 3,
    reminderPreference: '3_days',
    cancellation_notes: 'Sample preview card showing active monthly billing layout.',
    cancellationNotes: 'Sample preview card showing active monthly billing layout.',
    cancellation_url: 'https://example.com/cancel',
    cancellationUrl: 'https://example.com/cancel',
    isPreview: true,
    created_at: '2026-11-01T00:00:00.000Z',
    createdAt: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'preview-sample-2',
    name: '[Preview Sample] Cloud Storage 200GB',
    amount_minor: 21900,
    amountMinor: 21900,
    amount: 219,
    currency: 'INR',
    category: 'cloud_storage',
    billing_interval: 1,
    billingInterval: 1,
    billing_unit: 'month',
    billingUnit: 'month',
    billingCycle: 'monthly',
    next_renewal_date: '2026-12-05',
    nextRenewalDate: '2026-12-05',
    status: 'active',
    reminder_days: 1,
    reminderDays: 1,
    reminderPreference: '1_day',
    cancellation_notes: 'Sample preview card demonstrating category and renewal badges.',
    cancellationNotes: 'Sample preview card demonstrating category and renewal badges.',
    cancellation_url: null,
    cancellationUrl: null,
    isPreview: true,
    created_at: '2026-11-01T00:00:00.000Z',
    createdAt: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'preview-sample-3',
    name: '[Preview Sample] Music Family Plan',
    amount_minor: 17900,
    amountMinor: 17900,
    amount: 179,
    currency: 'INR',
    category: 'music',
    billing_interval: 1,
    billingInterval: 1,
    billing_unit: 'month',
    billingUnit: 'month',
    billingCycle: 'monthly',
    next_renewal_date: '2026-12-12',
    nextRenewalDate: '2026-12-12',
    status: 'paused',
    reminder_days: 0,
    reminderDays: 0,
    reminderPreference: 'none',
    cancellation_notes: 'Sample preview card demonstrating paused status styling.',
    cancellationNotes: 'Sample preview card demonstrating paused status styling.',
    cancellation_url: null,
    cancellationUrl: null,
    isPreview: true,
    created_at: '2026-11-01T00:00:00.000Z',
    createdAt: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  },
] as const;
