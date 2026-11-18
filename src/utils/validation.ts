import {
  MAX_BILLING_INTERVAL,
  MAX_CANCELLATION_NOTES_LENGTH,
  MAX_SUBSCRIPTION_NAME_LENGTH,
  SUPPORTED_BILLING_UNITS,
  SUPPORTED_CATEGORIES,
  SUPPORTED_CURRENCIES,
  SUPPORTED_STATUSES,
} from '../constants/app';
import {
  BillingCycle,
  BillingUnit,
  CreateSubscriptionInput,
  CurrencyCode,
  SubscriptionCategory,
  SubscriptionFormErrors,
  SubscriptionFormValues,
  SubscriptionStatus,
  UpdateSubscriptionInput,
} from '../types';

export class SubscriptionValidationError extends Error {
  public readonly fieldErrors: Record<string, string>;

  constructor(message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = 'SubscriptionValidationError';
    this.fieldErrors = fieldErrors;
  }
}

export interface ValidatedCreateSubscriptionData {
  id?: string;
  name: string;
  amount_minor: number;
  currency: CurrencyCode;
  category: SubscriptionCategory;
  billing_interval: number;
  billing_unit: BillingUnit;
  next_renewal_date: string;
  status: SubscriptionStatus;
  reminder_days: number;
  cancellation_notes: string | null;
  cancellation_url: string | null;
}

export interface ValidatedUpdateSubscriptionData {
  name?: string;
  amount_minor?: number;
  currency?: CurrencyCode;
  category?: SubscriptionCategory;
  billing_interval?: number;
  billing_unit?: BillingUnit;
  next_renewal_date?: string;
  status?: SubscriptionStatus;
  reminder_days?: number;
  cancellation_notes?: string | null;
  hasCancellationNotes: boolean;
  cancellation_url?: string | null;
  hasCancellationUrl: boolean;
}

/**
 * Validates that a string is a real Gregorian calendar date in strict YYYY-MM-DD format.
 * Rejects impossible dates such as 2026-02-30, 2025-02-29, or 2026-04-31.
 */
export function isValidCalendarDate(dateStr: unknown): dateStr is string {
  if (typeof dateStr !== 'string') {
    return false;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1970 || year > 2100) {
    return false;
  }
  if (month < 1 || month > 12) {
    return false;
  }

  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonths = [
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  const maxDay = daysInMonths[month - 1];
  return day >= 1 && day <= maxDay;
}

/**
 * Validates an integer minor currency amount (e.g. paise for INR).
 * Must be a positive safe integer (> 0), never NaN, Infinity, or floating-point.
 */
export function isValidMinorAmount(amountMinor: unknown): amountMinor is number {
  return (
    typeof amountMinor === 'number' &&
    Number.isFinite(amountMinor) &&
    Number.isSafeInteger(amountMinor) &&
    amountMinor > 0
  );
}

/**
 * Validates a major currency input (number or string, e.g. 649 or "199.50")
 * and converts it into integer minor units (paise) WITHOUT silent rounding of invalid decimals.
 * Throws SubscriptionValidationError if the input is NaN, Infinity, <= 0, or has > 2 decimal places.
 */
export function majorAmountToMinorUnits(majorInput: number | string): number {
  if (typeof majorInput === 'number') {
    if (!Number.isFinite(majorInput) || Number.isNaN(majorInput) || majorInput <= 0) {
      throw new SubscriptionValidationError('Amount must be greater than ₹0', {
        amount: 'Amount must be greater than ₹0',
      });
    }
    const str = majorInput.toString();
    if (!/^\d+(\.\d{1,2})?$/.test(str)) {
      throw new SubscriptionValidationError(
        'Amount can have at most 2 decimal places for INR',
        {
          amount: 'Amount can have at most 2 decimal places for INR',
        }
      );
    }
    const [wholePart, fracPart = ''] = str.split('.');
    const paddedFrac = (fracPart + '00').slice(0, 2);
    const minor = Number(wholePart) * 100 + Number(paddedFrac);
    if (!isValidMinorAmount(minor)) {
      throw new SubscriptionValidationError('Amount exceeds supported limit', {
        amount: 'Amount exceeds supported limit',
      });
    }
    return minor;
  }

  if (typeof majorInput === 'string') {
    const trimmed = majorInput.trim();
    if (!trimmed) {
      throw new SubscriptionValidationError('Enter a subscription amount', {
        amount: 'Enter a subscription amount',
      });
    }
    if (trimmed.startsWith('-')) {
      throw new SubscriptionValidationError('Amount cannot be negative', {
        amount: 'Amount cannot be negative',
      });
    }
    if (/^\d+\.\d{3,}$/.test(trimmed)) {
      throw new SubscriptionValidationError(
        'Amount can have at most 2 decimal places for INR',
        {
          amount: 'Amount can have at most 2 decimal places for INR',
        }
      );
    }
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      throw new SubscriptionValidationError(
        'Enter a valid positive amount (e.g. 649 or 199.50)',
        {
          amount: 'Enter a valid positive amount (e.g. 649 or 199.50)',
        }
      );
    }
    const [wholePart, fracPart = ''] = trimmed.split('.');
    const paddedFrac = (fracPart + '00').slice(0, 2);
    const minor = Number(wholePart) * 100 + Number(paddedFrac);
    if (!isValidMinorAmount(minor)) {
      throw new SubscriptionValidationError('Amount must be greater than ₹0', {
        amount: 'Amount must be greater than ₹0',
      });
    }
    return minor;
  }

  throw new SubscriptionValidationError('Enter a subscription amount', {
    amount: 'Enter a subscription amount',
  });
}

/**
 * Converts integer minor units (e.g. 64900) into major units (649) for display.
 */
export function minorUnitsToMajorAmount(amountMinor: number): number {
  if (!Number.isFinite(amountMinor)) {
    return 0;
  }
  return amountMinor / 100;
}

/**
 * Converts stored integer minor units (paise) into an editable form string without trailing `.00` noise,
 * while preserving exact non-zero paise (e.g. 64900 -> "649", 19950 -> "199.50", 19905 -> "199.05").
 */
export function minorUnitsToFormAmountString(amountMinor: number): string {
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
    return '';
  }
  const rounded = Math.round(amountMinor);
  const rupees = Math.floor(rounded / 100);
  const paise = rounded % 100;
  if (paise === 0) {
    return String(rupees);
  }
  return `${rupees}.${String(paise).padStart(2, '0')}`;
}

export function isValidCurrencyCode(currency: unknown): currency is CurrencyCode {
  return (
    typeof currency === 'string' &&
    (SUPPORTED_CURRENCIES as ReadonlyArray<string>).includes(currency)
  );
}

export function isValidBillingInterval(interval: unknown): interval is number {
  return (
    typeof interval === 'number' &&
    Number.isFinite(interval) &&
    Number.isSafeInteger(interval) &&
    interval > 0 &&
    interval <= MAX_BILLING_INTERVAL
  );
}

export function isValidBillingUnit(unit: unknown): unit is BillingUnit {
  return (
    typeof unit === 'string' &&
    (SUPPORTED_BILLING_UNITS as ReadonlyArray<string>).includes(unit)
  );
}

export function isValidSubscriptionCategory(
  category: unknown
): category is SubscriptionCategory {
  return (
    typeof category === 'string' &&
    (SUPPORTED_CATEGORIES as ReadonlyArray<string>).includes(category)
  );
}

export function isValidSubscriptionStatus(status: unknown): status is SubscriptionStatus {
  return (
    typeof status === 'string' &&
    (SUPPORTED_STATUSES as ReadonlyArray<string>).includes(status)
  );
}

export function isValidReminderDays(days: unknown): days is number {
  return (
    typeof days === 'number' &&
    Number.isFinite(days) &&
    Number.isSafeInteger(days) &&
    days >= 0 &&
    days <= 365
  );
}

/**
 * Validates an optional cancellation URL. Must be http:// or https:// with a non-empty host.
 */
export function isValidOptionalUrl(url: unknown): boolean {
  if (url === undefined || url === null || url === '') {
    return true;
  }
  if (typeof url !== 'string') {
    return false;
  }
  const trimmed = url.trim();
  if (trimmed.length === 0) {
    return true;
  }
  if (/\s/.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    const hasEmbeddedCredentials =
      Boolean((parsed as { username?: string }).username) ||
      Boolean((parsed as { password?: string }).password) ||
      /^https?:\/\/[^/?#]*@/.test(trimmed);
    if (hasEmbeddedCredentials) {
      return false;
    }
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      Boolean(parsed.hostname) &&
      parsed.hostname.includes('.')
    );
  } catch {
    return false;
  }
}

function resolveMinorAmountFromInput(input: {
  amountMinor?: number;
  amount_minor?: number;
  amount?: number | string;
}): number {
  const rawMinor = input.amountMinor !== undefined ? input.amountMinor : input.amount_minor;
  if (rawMinor !== undefined) {
    if (!isValidMinorAmount(rawMinor)) {
      throw new SubscriptionValidationError(
        'amount_minor must be a positive integer in minor units (paise)',
        {
          amount_minor: 'Must be a positive integer in minor currency units',
        }
      );
    }
    return rawMinor;
  }

  if (input.amount !== undefined) {
    return majorAmountToMinorUnits(input.amount);
  }

  throw new SubscriptionValidationError('Subscription amount is required', {
    amount_minor: 'Subscription amount is required',
  });
}

/**
 * Validates and normalizes a CreateSubscriptionInput payload.
 */
export function validateCreateSubscriptionInput(
  input: CreateSubscriptionInput
): ValidatedCreateSubscriptionData {
  const fieldErrors: Record<string, string> = {};

  if (!input || typeof input !== 'object') {
    throw new SubscriptionValidationError('Invalid subscription input payload');
  }

  // 1. Name (trimmed, nonempty, <= 80 chars, Unicode supported)
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) {
    fieldErrors.name = 'Subscription name is required';
  } else if (Array.from(name).length > MAX_SUBSCRIPTION_NAME_LENGTH) {
    fieldErrors.name = `Subscription name must be at most ${MAX_SUBSCRIPTION_NAME_LENGTH} characters`;
  }

  // 2. Amount (minor units)
  let amountMinor = 0;
  try {
    amountMinor = resolveMinorAmountFromInput(input);
  } catch (err) {
    if (err instanceof SubscriptionValidationError) {
      fieldErrors.amount_minor = err.message;
    } else {
      fieldErrors.amount_minor = 'Invalid subscription amount';
    }
  }

  // 3. Currency
  const currency = input.currency ?? 'INR';
  if (!isValidCurrencyCode(currency)) {
    fieldErrors.currency = `Unsupported currency code: ${String(currency)}`;
  }

  // 4. Category
  if (!isValidSubscriptionCategory(input.category)) {
    fieldErrors.category = `Unsupported subscription category: ${String(input.category)}`;
  }

  // 5. Billing interval
  const billingInterval =
    input.billingInterval ?? input.billing_interval ?? 1;
  if (!isValidBillingInterval(billingInterval)) {
    fieldErrors.billing_interval = 'Billing interval must be a positive integer';
  }

  // 6. Billing unit
  const billingUnit = input.billingUnit ?? input.billing_unit;
  if (!isValidBillingUnit(billingUnit)) {
    fieldErrors.billing_unit = `Unsupported billing unit: ${String(billingUnit)}`;
  }

  // 7. Next renewal date
  const nextRenewalDate = input.nextRenewalDate ?? input.next_renewal_date ?? '';
  if (!isValidCalendarDate(nextRenewalDate)) {
    fieldErrors.next_renewal_date =
      'Next renewal date must be a valid calendar date in YYYY-MM-DD format';
  }

  // 8. Status
  const status = input.status ?? 'active';
  if (!isValidSubscriptionStatus(status)) {
    fieldErrors.status = `Unsupported subscription status: ${String(status)}`;
  }

  // 9. Reminder days
  const reminderDays = input.reminderDays ?? input.reminder_days ?? 3;
  if (!isValidReminderDays(reminderDays)) {
    fieldErrors.reminder_days = 'Reminder days must be a nonnegative integer';
  }

  // 10. Optional cancellation notes
  const rawNotes =
    input.cancellationNotes !== undefined
      ? input.cancellationNotes
      : input.cancellation_notes;
  let cancellationNotes: string | null = null;
  if (rawNotes !== undefined && rawNotes !== null) {
    if (typeof rawNotes !== 'string') {
      fieldErrors.cancellation_notes = 'Cancellation notes must be a string or null';
    } else {
      const trimmedNotes = rawNotes.trim();
      if (Array.from(trimmedNotes).length > MAX_CANCELLATION_NOTES_LENGTH) {
        fieldErrors.cancellation_notes = `Cancellation notes cannot exceed ${MAX_CANCELLATION_NOTES_LENGTH} characters`;
      } else {
        cancellationNotes = trimmedNotes.length > 0 ? trimmedNotes : null;
      }
    }
  }

  // 11. Optional cancellation URL
  const rawUrl =
    input.cancellationUrl !== undefined ? input.cancellationUrl : input.cancellation_url;
  let cancellationUrl: string | null = null;
  if (!isValidOptionalUrl(rawUrl)) {
    fieldErrors.cancellation_url = 'Cancellation URL must be a valid http:// or https:// URL';
  } else if (typeof rawUrl === 'string' && rawUrl.trim().length > 0) {
    cancellationUrl = rawUrl.trim();
  }

  // 12. Optional custom ID
  let customId: string | undefined;
  if (input.id !== undefined) {
    if (typeof input.id !== 'string' || input.id.trim().length === 0) {
      fieldErrors.id = 'Subscription ID must be a non-empty string when provided';
    } else {
      customId = input.id.trim();
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstMessage = Object.values(fieldErrors)[0];
    throw new SubscriptionValidationError(firstMessage, fieldErrors);
  }

  return {
    id: customId,
    name,
    amount_minor: amountMinor,
    currency: currency as CurrencyCode,
    category: input.category,
    billing_interval: billingInterval,
    billing_unit: billingUnit as BillingUnit,
    next_renewal_date: nextRenewalDate,
    status: status as SubscriptionStatus,
    reminder_days: reminderDays,
    cancellation_notes: cancellationNotes,
    cancellation_url: cancellationUrl,
  };
}

/**
 * Validates and normalizes an UpdateSubscriptionInput payload.
 * Distinguishes omitted fields (undefined) from explicitly cleared nullable fields (null or '').
 */
export function validateUpdateSubscriptionInput(
  input: UpdateSubscriptionInput
): ValidatedUpdateSubscriptionData {
  if (!input || typeof input !== 'object') {
    throw new SubscriptionValidationError('Invalid update input payload');
  }

  const fieldErrors: Record<string, string> = {};
  const result: ValidatedUpdateSubscriptionData = {
    hasCancellationNotes: false,
    hasCancellationUrl: false,
  };

  if (input.name !== undefined) {
    const trimmed = typeof input.name === 'string' ? input.name.trim() : '';
    if (!trimmed) {
      fieldErrors.name = 'Subscription name cannot be empty';
    } else if (Array.from(trimmed).length > MAX_SUBSCRIPTION_NAME_LENGTH) {
      fieldErrors.name = `Subscription name must be at most ${MAX_SUBSCRIPTION_NAME_LENGTH} characters`;
    } else {
      result.name = trimmed;
    }
  }

  const hasAmountInput =
    input.amountMinor !== undefined ||
    input.amount_minor !== undefined ||
    input.amount !== undefined;
  if (hasAmountInput) {
    try {
      result.amount_minor = resolveMinorAmountFromInput(input);
    } catch (err) {
      fieldErrors.amount_minor =
        err instanceof SubscriptionValidationError
          ? err.message
          : 'Invalid subscription amount';
    }
  }

  if (input.currency !== undefined) {
    if (!isValidCurrencyCode(input.currency)) {
      fieldErrors.currency = `Unsupported currency code: ${String(input.currency)}`;
    } else {
      result.currency = input.currency;
    }
  }

  if (input.category !== undefined) {
    if (!isValidSubscriptionCategory(input.category)) {
      fieldErrors.category = `Unsupported subscription category: ${String(input.category)}`;
    } else {
      result.category = input.category;
    }
  }

  const rawInterval =
    input.billingInterval !== undefined ? input.billingInterval : input.billing_interval;
  if (rawInterval !== undefined) {
    if (!isValidBillingInterval(rawInterval)) {
      fieldErrors.billing_interval = 'Billing interval must be a positive integer';
    } else {
      result.billing_interval = rawInterval;
    }
  }

  const rawUnit = input.billingUnit !== undefined ? input.billingUnit : input.billing_unit;
  if (rawUnit !== undefined) {
    if (!isValidBillingUnit(rawUnit)) {
      fieldErrors.billing_unit = `Unsupported billing unit: ${String(rawUnit)}`;
    } else {
      result.billing_unit = rawUnit;
    }
  }

  const rawDate =
    input.nextRenewalDate !== undefined
      ? input.nextRenewalDate
      : input.next_renewal_date;
  if (rawDate !== undefined) {
    if (!isValidCalendarDate(rawDate)) {
      fieldErrors.next_renewal_date =
        'Next renewal date must be a valid calendar date in YYYY-MM-DD format';
    } else {
      result.next_renewal_date = rawDate;
    }
  }

  if (input.status !== undefined) {
    if (!isValidSubscriptionStatus(input.status)) {
      fieldErrors.status = `Unsupported subscription status: ${String(input.status)}`;
    } else {
      result.status = input.status;
    }
  }

  const rawReminderDays =
    input.reminderDays !== undefined ? input.reminderDays : input.reminder_days;
  if (rawReminderDays !== undefined) {
    if (!isValidReminderDays(rawReminderDays)) {
      fieldErrors.reminder_days = 'Reminder days must be a nonnegative integer';
    } else {
      result.reminder_days = rawReminderDays;
    }
  }

  // Distinguish omitted vs explicitly cleared cancellation_notes
  if (
    Object.prototype.hasOwnProperty.call(input, 'cancellationNotes') ||
    Object.prototype.hasOwnProperty.call(input, 'cancellation_notes')
  ) {
    const rawNotes =
      input.cancellationNotes !== undefined
        ? input.cancellationNotes
        : input.cancellation_notes;
    if (rawNotes !== undefined) {
      result.hasCancellationNotes = true;
      if (rawNotes === null) {
        result.cancellation_notes = null;
      } else if (typeof rawNotes === 'string') {
        const trimmed = rawNotes.trim();
        if (Array.from(trimmed).length > MAX_CANCELLATION_NOTES_LENGTH) {
          fieldErrors.cancellation_notes = `Cancellation notes cannot exceed ${MAX_CANCELLATION_NOTES_LENGTH} characters`;
        } else {
          result.cancellation_notes = trimmed.length > 0 ? trimmed : null;
        }
      } else {
        fieldErrors.cancellation_notes = 'Cancellation notes must be a string or null';
      }
    }
  }

  // Distinguish omitted vs explicitly cleared cancellation_url
  if (
    Object.prototype.hasOwnProperty.call(input, 'cancellationUrl') ||
    Object.prototype.hasOwnProperty.call(input, 'cancellation_url')
  ) {
    const rawUrl =
      input.cancellationUrl !== undefined ? input.cancellationUrl : input.cancellation_url;
    if (rawUrl !== undefined) {
      result.hasCancellationUrl = true;
      if (rawUrl === null || (typeof rawUrl === 'string' && rawUrl.trim().length === 0)) {
        result.cancellation_url = null;
      } else if (!isValidOptionalUrl(rawUrl)) {
        fieldErrors.cancellation_url =
          'Cancellation URL must be a valid http:// or https:// URL';
      } else if (typeof rawUrl === 'string') {
        result.cancellation_url = rawUrl.trim();
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstMessage = Object.values(fieldErrors)[0];
    throw new SubscriptionValidationError(firstMessage, fieldErrors);
  }

  return result;
}

/**
 * Maps a form's `billingCycle`, `customInterval`, and `customUnit` into SQLite `billing_interval` and `billing_unit`.
 */
export function resolveFormBillingCycle(values: {
  billingCycle: BillingCycle;
  customInterval: string;
  customUnit: BillingUnit;
}): {
  billingInterval: number;
  billingUnit: BillingUnit;
  error?: string;
} {
  switch (values.billingCycle) {
    case 'weekly':
      return { billingInterval: 1, billingUnit: 'week' };
    case 'monthly':
      return { billingInterval: 1, billingUnit: 'month' };
    case 'quarterly':
      return { billingInterval: 3, billingUnit: 'month' };
    case 'yearly':
      return { billingInterval: 1, billingUnit: 'year' };
    case 'custom': {
      const trimmed = values.customInterval.trim();
      if (!/^\d+$/.test(trimmed)) {
        return {
          billingInterval: 0,
          billingUnit: values.customUnit,
          error: 'Enter a whole number greater than 0 for custom billing interval',
        };
      }
      const parsed = Number(trimmed);
      if (!isValidBillingInterval(parsed)) {
        return {
          billingInterval: 0,
          billingUnit: values.customUnit,
          error: `Interval must be between 1 and ${MAX_BILLING_INTERVAL}`,
        };
      }
      if (!isValidBillingUnit(values.customUnit)) {
        return {
          billingInterval: parsed,
          billingUnit: 'month',
          error: 'Select a valid billing unit (weeks, months, or years)',
        };
      }
      return {
        billingInterval: parsed,
        billingUnit: values.customUnit,
      };
    }
  }
}

/**
 * Pure validation function for the Phase 4 Add/Edit Subscription form state.
 * Returns field-specific errors and the normalized SQLite payload when valid.
 */
export function validateSubscriptionFormState(
  values: SubscriptionFormValues,
  options: {
    mode?: 'create' | 'edit';
    originalRenewalDate?: string;
    todayDateStr?: string;
  } = {}
): {
  isValid: boolean;
  errors: SubscriptionFormErrors;
  normalizedPayload?: CreateSubscriptionInput;
} {
  const { mode = 'create', originalRenewalDate, todayDateStr } = options;
  const errors: SubscriptionFormErrors = {};

  // 1. Subscription name
  const trimmedName = values.name.trim();
  if (!trimmedName) {
    errors.name = 'Subscription name is required';
  } else if (Array.from(trimmedName).length > MAX_SUBSCRIPTION_NAME_LENGTH) {
    errors.name = `Name must be ${MAX_SUBSCRIPTION_NAME_LENGTH} characters or fewer`;
  }

  // 2. Amount
  let amountMinor = 0;
  try {
    amountMinor = majorAmountToMinorUnits(values.amount);
  } catch (err) {
    errors.amount =
      err instanceof Error ? err.message : 'Enter a valid positive amount in INR (₹)';
  }

  // 3. Billing cycle & custom interval
  const resolvedBilling = resolveFormBillingCycle({
    billingCycle: values.billingCycle,
    customInterval: values.customInterval,
    customUnit: values.customUnit,
  });
  if (resolvedBilling.error) {
    errors.customInterval = resolvedBilling.error;
  }

  // 4. Category
  if (!isValidSubscriptionCategory(values.category)) {
    errors.category = 'Select a valid subscription category';
  }

  // 5. Next renewal date
  const trimmedDate = values.nextRenewalDate.trim();
  if (!trimmedDate) {
    errors.nextRenewalDate = 'Select the next renewal date';
  } else if (!isValidCalendarDate(trimmedDate)) {
    errors.nextRenewalDate = 'Enter a valid calendar date in YYYY-MM-DD format';
  } else if (
    mode === 'create' &&
    todayDateStr &&
    isValidCalendarDate(todayDateStr) &&
    trimmedDate < todayDateStr
  ) {
    errors.nextRenewalDate = 'Next renewal date must be today or a future date';
  } else if (
    mode === 'edit' &&
    todayDateStr &&
    isValidCalendarDate(todayDateStr) &&
    trimmedDate < todayDateStr &&
    trimmedDate !== originalRenewalDate
  ) {
    errors.nextRenewalDate =
      'New renewal date must be today or in the future (or keep the existing date)';
  }

  // 6. Reminder days
  if (!isValidReminderDays(values.reminderDays)) {
    errors.reminderDays = 'Select a valid reminder preference';
  }

  // 7. Cancellation notes
  const trimmedNotes = values.cancellationNotes.trim();
  if (Array.from(trimmedNotes).length > MAX_CANCELLATION_NOTES_LENGTH) {
    errors.cancellationNotes = `Cancellation notes must be ${MAX_CANCELLATION_NOTES_LENGTH} characters or fewer`;
  }

  // 8. Cancellation URL
  const trimmedUrl = (values.cancellationUrl ?? '').trim();
  if (trimmedUrl.length > 0 && !isValidOptionalUrl(trimmedUrl)) {
    errors.cancellationUrl = 'Enter a valid http:// or https:// URL';
  }

  const isValid = Object.keys(errors).length === 0;

  if (!isValid) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    normalizedPayload: {
      name: trimmedName,
      amountMinor,
      currency: 'INR',
      category: values.category,
      billingInterval: resolvedBilling.billingInterval,
      billingUnit: resolvedBilling.billingUnit,
      nextRenewalDate: trimmedDate,
      reminderDays: values.reminderDays,
      cancellationNotes: trimmedNotes.length > 0 ? trimmedNotes : null,
      cancellationUrl: trimmedUrl.length > 0 ? trimmedUrl : null,
    },
  };
}

export const UNSAVED_CHANGES_DIALOG_CONFIG = {
  title: 'Discard changes?',
  message: 'You have unsaved changes. Are you sure you want to leave?',
  keepEditingLabel: 'Keep editing',
  discardLabel: 'Discard changes',
} as const;

/**
 * Pure helper to determine whether the user has modified any field in the form
 * compared to its initial state. Used for unsaved changes protection.
 */
export function hasUnsavedFormChanges(
  initialValues: SubscriptionFormValues,
  currentValues: SubscriptionFormValues
): boolean {
  return (
    initialValues.name.trim() !== currentValues.name.trim() ||
    initialValues.amount.trim() !== currentValues.amount.trim() ||
    initialValues.billingCycle !== currentValues.billingCycle ||
    (currentValues.billingCycle === 'custom' &&
      (initialValues.customInterval.trim() !== currentValues.customInterval.trim() ||
        initialValues.customUnit !== currentValues.customUnit)) ||
    initialValues.nextRenewalDate.trim() !== currentValues.nextRenewalDate.trim() ||
    initialValues.category !== currentValues.category ||
    initialValues.reminderDays !== currentValues.reminderDays ||
    initialValues.cancellationNotes.trim() !== currentValues.cancellationNotes.trim() ||
    (initialValues.cancellationUrl ?? '').trim() !==
      (currentValues.cancellationUrl ?? '').trim()
  );
}
