import { BillingUnit } from '../types';
import { isValidCalendarDate, SubscriptionValidationError } from './validation';

export interface LocalCalendarDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export type RenewalUrgencyStatus = 'overdue' | 'due_today' | 'upcoming';

export interface RenewalDateEvaluation {
  dateString: string;
  formattedDate: string;
  daysRemaining: number;
  status: RenewalUrgencyStatus;
  statusLabel: string;
}

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Checks whether a 4-digit Gregorian year is a leap year.
 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Returns the number of days in a given 1-indexed month (1 = January .. 12 = December).
 */
export function getDaysInMonth(year: number, month: number): number {
  switch (month) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    case 2:
      return isLeapYear(year) ? 29 : 28;
    default:
      throw new SubscriptionValidationError(`Invalid month: ${month}`, {
        next_renewal_date: `Invalid month: ${month}`,
      });
  }
}

/**
 * Safely parses a `YYYY-MM-DD` string into year, month, day integers without UTC shift.
 * Returns `null` if the string is not a valid calendar date.
 */
export function parseCalendarDate(dateString: string): LocalCalendarDate | null {
  if (!isValidCalendarDate(dateString)) {
    return null;
  }
  const [yearStr, monthStr, dayStr] = dateString.split('-');
  return {
    year: Number(yearStr),
    month: Number(monthStr),
    day: Number(dayStr),
  };
}

/**
 * Strictly parses a `YYYY-MM-DD` calendar date string or throws `SubscriptionValidationError`.
 */
export function parseCalendarDateStrict(
  dateString: string,
  fieldName = 'date'
): LocalCalendarDate {
  const parsed = parseCalendarDate(dateString);
  if (!parsed) {
    throw new SubscriptionValidationError(
      `Invalid calendar date "${String(dateString)}" for ${fieldName}`,
      { [fieldName]: 'Must be a valid calendar date in YYYY-MM-DD format' }
    );
  }
  return parsed;
}

/**
 * Formats a `LocalCalendarDate` back into `YYYY-MM-DD`.
 */
export function formatCalendarDateParts(parts: LocalCalendarDate): string {
  const y = String(parts.year).padStart(4, '0');
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns the local device calendar date in `YYYY-MM-DD` format.
 */
export function getTodayCalendarDateString(now: Date = new Date()): string {
  return formatCalendarDateParts({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  });
}

/**
 * Converts a `LocalCalendarDate` to an integer epoch day number
 * so day-difference arithmetic is completely immune to DST and timezone offsets.
 */
export function toEpochDayNumber(parts: LocalCalendarDate): number {
  const utcMs = Date.UTC(parts.year, parts.month - 1, parts.day);
  return Math.round(utcMs / 86_400_000);
}

/**
 * Converts an integer epoch day number back into a `LocalCalendarDate`.
 */
export function fromEpochDayNumber(epochDay: number): LocalCalendarDate {
  const dt = new Date(epochDay * 86_400_000);
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

/**
 * Adds a signed integer number of calendar days to a `YYYY-MM-DD` string.
 */
export function addCalendarDays(dateString: string, daysToAdd: number): string {
  const parsed = parseCalendarDateStrict(dateString, 'date');
  if (!Number.isSafeInteger(daysToAdd)) {
    throw new SubscriptionValidationError(
      `Invalid days offset: ${String(daysToAdd)}`
    );
  }
  const targetDay = toEpochDayNumber(parsed) + daysToAdd;
  return formatCalendarDateParts(fromEpochDayNumber(targetDay));
}

/**
 * Calculates the signed integer number of calendar days from `referenceDateStr`
 * until `renewalDateStr`.
 */
export function calculateDaysRemaining(
  renewalDateStr: string,
  referenceDateStr: string = getTodayCalendarDateString()
): number {
  const target = parseCalendarDate(renewalDateStr);
  const ref = parseCalendarDate(referenceDateStr);
  if (!target || !ref) {
    return 0;
  }
  return toEpochDayNumber(target) - toEpochDayNumber(ref);
}

/**
 * Strictly calculates the signed integer number of calendar days from `referenceDateStr`
 * until `renewalDateStr`, throwing `SubscriptionValidationError` if either date is invalid.
 */
export function getDaysUntilRenewalStrict(
  renewalDateStr: string,
  referenceDateStr: string = getTodayCalendarDateString()
): number {
  const target = parseCalendarDateStrict(renewalDateStr, 'renewalDate');
  const ref = parseCalendarDateStrict(referenceDateStr, 'referenceDate');
  return toEpochDayNumber(target) - toEpochDayNumber(ref);
}

/**
 * Formats a `YYYY-MM-DD` string into a human-friendly local calendar label (e.g. `1 Dec 2026`).
 * Never interprets the date string as a UTC timestamp.
 */
export function formatLocalCalendarDate(dateString: string): string {
  const parsed = parseCalendarDate(dateString);
  if (!parsed) {
    return dateString.trim() || 'Not set';
  }
  const monthName = MONTH_SHORT_NAMES[parsed.month - 1] ?? '';
  return `${parsed.day} ${monthName} ${parsed.year}`;
}

/**
 * Evaluates a subscription's `next_renewal_date` relative to `referenceDateStr` (local today).
 * Does NOT auto-advance overdue dates; explicitly reports `'overdue'` status.
 */
export function evaluateRenewalDate(
  renewalDateStr: string,
  referenceDateStr: string = getTodayCalendarDateString()
): RenewalDateEvaluation {
  const daysRemaining = calculateDaysRemaining(renewalDateStr, referenceDateStr);
  const formattedDate = formatLocalCalendarDate(renewalDateStr);

  if (daysRemaining < 0) {
    const overdueDays = Math.abs(daysRemaining);
    return {
      dateString: renewalDateStr,
      formattedDate,
      daysRemaining,
      status: 'overdue',
      statusLabel:
        overdueDays === 1
          ? 'Overdue (1 day ago)'
          : `Overdue (${overdueDays} days ago)`,
    };
  }

  if (daysRemaining === 0) {
    return {
      dateString: renewalDateStr,
      formattedDate,
      daysRemaining: 0,
      status: 'due_today',
      statusLabel: 'Due today',
    };
  }

  return {
    dateString: renewalDateStr,
    formattedDate,
    daysRemaining,
    status: 'upcoming',
    statusLabel: daysRemaining === 1 ? 'In 1 day' : `In ${daysRemaining} days`,
  };
}

/**
 * Computes the calendar date at `stepIndex` billing cycles from `anchorDateStr`,
 * preserving the original billing-day anchor across short months and leap years:
 * - Weekly: advances by `stepIndex * billingInterval * 7` days.
 * - Monthly: advances by `stepIndex * billingInterval` months from `anchorDateStr`
 *   and clamps `anchor.day` to the target month's length (so Jan 31 -> Feb 28/29 -> Mar 31 -> Apr 30).
 * - Yearly: advances by `stepIndex * billingInterval` years from `anchorDateStr`
 *   and clamps `anchor.day` to `getDaysInMonth(targetYear, anchor.month)`
 *   (so 2024-02-29 -> 2025-02-28 -> 2026-02-28 -> 2027-02-28 -> 2028-02-29).
 */
export function stepAnchorRecurrenceDate(
  anchorDateStr: string,
  billingInterval: number,
  billingUnit: BillingUnit,
  stepIndex: number
): string {
  const anchor = parseCalendarDateStrict(anchorDateStr, 'anchorDate');
  if (!Number.isSafeInteger(billingInterval) || billingInterval <= 0) {
    throw new SubscriptionValidationError(
      `Invalid billing interval: ${String(billingInterval)}`,
      { billing_interval: 'Billing interval must be a positive integer' }
    );
  }
  if (!Number.isSafeInteger(stepIndex)) {
    throw new SubscriptionValidationError(
      `Invalid recurrence step index: ${String(stepIndex)}`
    );
  }

  if (stepIndex === 0) {
    return formatCalendarDateParts(anchor);
  }

  if (billingUnit === 'week') {
    const daysOffset = stepIndex * billingInterval * 7;
    const targetDay = toEpochDayNumber(anchor) + daysOffset;
    return formatCalendarDateParts(fromEpochDayNumber(targetDay));
  }

  if (billingUnit === 'month') {
    const totalMonthsOffset = stepIndex * billingInterval;
    const absoluteMonthIndex =
      anchor.year * 12 + (anchor.month - 1) + totalMonthsOffset;
    const nextYear = Math.floor(absoluteMonthIndex / 12);
    const nextMonth = (((absoluteMonthIndex % 12) + 12) % 12) + 1;
    const maxDay = getDaysInMonth(nextYear, nextMonth);
    return formatCalendarDateParts({
      year: nextYear,
      month: nextMonth,
      day: Math.min(anchor.day, maxDay),
    });
  }

  if (billingUnit === 'year') {
    const nextYear = anchor.year + stepIndex * billingInterval;
    const maxDay = getDaysInMonth(nextYear, anchor.month);
    return formatCalendarDateParts({
      year: nextYear,
      month: anchor.month,
      day: Math.min(anchor.day, maxDay),
    });
  }

  throw new SubscriptionValidationError(
    `Unsupported billing unit: ${String(billingUnit)}`,
    { billing_unit: 'Unsupported billing unit' }
  );
}

/**
 * Advances a single `YYYY-MM-DD` calendar date by 1 cycle of `(billingInterval, billingUnit)`.
 */
export function advanceRenewalCalendarDate(
  dateString: string,
  billingInterval: number,
  billingUnit: BillingUnit
): string {
  return stepAnchorRecurrenceDate(dateString, billingInterval, billingUnit, 1);
}

/**
 * Returns a localized time-of-day greeting using only the local device clock.
 */
export function getLocalTimeGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) {
    return 'Good morning';
  }
  if (hour >= 12 && hour < 17) {
    return 'Good afternoon';
  }
  return 'Good evening';
}
