import { getAllSubscriptions } from '../db/subscriptions';
import { Subscription } from '../types';
import { getTodayCalendarDateString } from '../utils/date';
import { isValidCalendarDate } from '../utils/validation';

export const CSV_COLUMNS = [
  'id',
  'name',
  'category',
  'amount',
  'currency',
  'billing_interval',
  'billing_unit',
  'next_renewal_date',
  'status',
  'reminder_days',
  'cancellation_notes',
  'cancellation_url',
  'created_at',
  'updated_at',
] as const;

export const CSV_HEADER_ROW = CSV_COLUMNS.join(',');
export const CSV_LINE_ENDING = '\r\n';

const FORMULA_TRIGGER_CHARS = new Set(['=', '+', '-', '@', '\t', '\r']);

export interface ExportPlatformDriver {
  writeCacheFileAsync(filename: string, content: string): Promise<string>;
  isSharingAvailableAsync(): Promise<boolean>;
  shareFileAsync(
    fileUri: string,
    options: { mimeType: string; dialogTitle: string; UTI: string }
  ): Promise<void>;
  deleteCacheFileAsync?(fileUri: string): Promise<void>;
}

export interface CsvExportResult {
  status: 'shared' | 'canceled' | 'unavailable' | 'error';
  filename: string;
  fileUri: string | null;
  recordCount: number;
  csvContent: string;
  errorMessage: string | null;
}

/**
 * Formats integer minor units (paise) into a 2-decimal major-unit string (e.g., `64900` -> `"649.00"`, `19950` -> `"199.50"`).
 */
export function formatMinorAmountForCsv(amountMinor: number): string {
  if (!Number.isFinite(amountMinor)) {
    return '0.00';
  }
  return (Math.round(amountMinor) / 100).toFixed(2);
}

/**
 * Neutralizes potential spreadsheet formula injection payloads.
 * Any string beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` (or leading whitespace followed by `=`, `+`, `-`, `@`)
 * is prefixed with a single quote (`'`) so Excel, Google Sheets, and Numbers treat it as literal text.
 */
export function sanitizeCsvFormulaInjection(value: string): string {
  if (value.length === 0) {
    return value;
  }

  const firstChar = value[0];
  if (FORMULA_TRIGGER_CHARS.has(firstChar)) {
    return `'${value}`;
  }

  const trimmed = value.trimStart();
  if (
    trimmed.length > 0 &&
    (trimmed[0] === '=' ||
      trimmed[0] === '+' ||
      trimmed[0] === '-' ||
      trimmed[0] === '@')
  ) {
    return `'${value}`;
  }

  return value;
}

/**
 * Escapes a single cell value according to RFC 4180 while optionally applying formula injection neutralization.
 * - Doubles any internal `"` characters (`""`).
 * - Wraps the field in double quotes (`"..."`) if it contains `,`, `"`, `\r`, `\n`, or leading/trailing whitespace.
 */
export function escapeCsvCell(
  rawValue: string | number | null | undefined,
  options: { preventFormulaInjection?: boolean } = {}
): string {
  if (rawValue === null || rawValue === undefined) {
    return '';
  }

  const { preventFormulaInjection = true } = options;
  let str = typeof rawValue === 'string' ? rawValue : String(rawValue);

  if (preventFormulaInjection && typeof rawValue === 'string') {
    str = sanitizeCsvFormulaInjection(str);
  }

  const needsQuotes =
    str.includes(',') ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r') ||
    str.startsWith(' ') ||
    str.endsWith(' ');

  if (!needsQuotes) {
    return str;
  }

  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Converts a single `Subscription` record into a CSV row matching `CSV_COLUMNS`.
 */
export function formatSubscriptionCsvRow(subscription: Subscription): string {
  const amountMinor =
    subscription.amount_minor ??
    subscription.amountMinor ??
    Math.round((subscription.amount ?? 0) * 100);
  const billingInterval =
    subscription.billing_interval ?? subscription.billingInterval ?? 1;
  const billingUnit =
    subscription.billing_unit ?? subscription.billingUnit ?? 'month';
  const nextRenewalDate =
    subscription.next_renewal_date ?? subscription.nextRenewalDate ?? '';
  const reminderDays =
    subscription.reminder_days ?? subscription.reminderDays ?? 0;
  const cancellationNotes =
    subscription.cancellation_notes ?? subscription.cancellationNotes ?? '';
  const cancellationUrl =
    subscription.cancellation_url ?? subscription.cancellationUrl ?? '';
  const createdAt = subscription.created_at ?? subscription.createdAt ?? '';
  const updatedAt = subscription.updated_at ?? subscription.updatedAt ?? '';

  const cells: string[] = [
    escapeCsvCell(subscription.id),
    escapeCsvCell(subscription.name),
    escapeCsvCell(subscription.category),
    escapeCsvCell(formatMinorAmountForCsv(amountMinor), {
      preventFormulaInjection: false,
    }),
    escapeCsvCell(subscription.currency),
    escapeCsvCell(billingInterval, { preventFormulaInjection: false }),
    escapeCsvCell(billingUnit),
    escapeCsvCell(nextRenewalDate),
    escapeCsvCell(subscription.status),
    escapeCsvCell(reminderDays, { preventFormulaInjection: false }),
    escapeCsvCell(cancellationNotes),
    escapeCsvCell(cancellationUrl),
    escapeCsvCell(createdAt),
    escapeCsvCell(updatedAt),
  ];

  return cells.join(',');
}

/**
 * Generates a complete UTF-8 CSV document with CRLF (`\r\n`) line endings for all provided subscriptions.
 * Always includes the 14-column header row even when 0 records exist.
 */
export function generateSubscriptionsCsv(
  subscriptions: ReadonlyArray<Subscription>
): string {
  const rows: string[] = [CSV_HEADER_ROW];
  for (const sub of subscriptions) {
    rows.push(formatSubscriptionCsvRow(sub));
  }
  return rows.join(CSV_LINE_ENDING) + CSV_LINE_ENDING;
}

/**
 * Builds the predictable CSV export filename: `SubTicker_Subscriptions_YYYY-MM-DD.csv`.
 */
export function getExportCsvFilename(
  dateStr: string = getTodayCalendarDateString()
): string {
  const safeDate = isValidCalendarDate(dateStr)
    ? dateStr
    : getTodayCalendarDateString();
  return `SubTicker_Subscriptions_${safeDate}.csv`;
}

function createExpoExportDriver(): ExportPlatformDriver {
  return {
    async writeCacheFileAsync(
      filename: string,
      content: string
    ): Promise<string> {
      const FileSystem = await import('expo-file-system');
      const file = new FileSystem.File(FileSystem.Paths.cache, filename);
      file.create({ intermediates: true, overwrite: true });
      await file.write(content, { encoding: 'utf8' });
      return file.uri;
    },

    async isSharingAvailableAsync(): Promise<boolean> {
      const Sharing = await import('expo-sharing');
      return Sharing.isAvailableAsync();
    },

    async shareFileAsync(
      fileUri: string,
      options: { mimeType: string; dialogTitle: string; UTI: string }
    ): Promise<void> {
      const Sharing = await import('expo-sharing');
      await Sharing.shareAsync(fileUri, {
        mimeType: options.mimeType,
        dialogTitle: options.dialogTitle,
        UTI: options.UTI,
      });
    },

    async deleteCacheFileAsync(fileUri: string): Promise<void> {
      try {
        const FileSystem = await import('expo-file-system');
        const file = new FileSystem.File(fileUri);
        if (file.exists) {
          file.delete();
        }
      } catch {
        // Best-effort temporary cache file cleanup
      }
    },
  };
}

/**
 * Best-effort sweep of any leftover `SubTicker_Subscriptions_*.csv` (and legacy `SubTrack_Subscriptions_*.csv`)
 * files in the app cache directory.
 * Called during full local data deletion so no exported subscription data persists in cache.
 */
export async function cleanupCachedCsvExports(): Promise<number> {
  let deletedCount = 0;
  try {
    const FileSystem = await import('expo-file-system');
    const cacheDir = new FileSystem.Directory(FileSystem.Paths.cache);
    if (!cacheDir.exists) {
      return 0;
    }
    for (const entry of cacheDir.list()) {
      if (
        entry instanceof FileSystem.File &&
        (entry.name.startsWith('SubTicker_Subscriptions_') ||
          entry.name.startsWith('SubTrack_Subscriptions_')) &&
        entry.name.endsWith('.csv')
      ) {
        try {
          entry.delete();
          deletedCount += 1;
        } catch {
          // Ignore individual file cleanup failures
        }
      }
    }
  } catch {
    // Gracefully ignore in non-native environments (e.g., Node test runner)
  }
  return deletedCount;
}

let customExportDriver: ExportPlatformDriver | null = null;

export function setExportPlatformDriver(driver: ExportPlatformDriver): void {
  customExportDriver = driver;
}

export function resetExportPlatformDriver(): void {
  customExportDriver = null;
}

export function getExportPlatformDriver(): ExportPlatformDriver {
  return customExportDriver ?? createExpoExportDriver();
}

function isUserCanceledShareError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const msg = error.message.toLowerCase();
  return (
    msg.includes('cancel') ||
    msg.includes('dismiss') ||
    msg.includes('user did not share') ||
    msg.includes('aborted')
  );
}

/**
 * Exports all subscriptions (`active`, `paused`, `archived`) from SQLite (or a supplied list)
 * to a UTF-8 CSV file in the app's temporary cache directory and opens the native share sheet.
 */
export async function exportSubscriptionsToCsv(options: {
  subscriptions?: ReadonlyArray<Subscription>;
  referenceDate?: string;
} = {}): Promise<CsvExportResult> {
  const filename = getExportCsvFilename(options.referenceDate);
  const driver = getExportPlatformDriver();

  let records: ReadonlyArray<Subscription>;
  try {
    records = options.subscriptions ?? (await getAllSubscriptions());
  } catch (error) {
    return {
      status: 'error',
      filename,
      fileUri: null,
      recordCount: 0,
      csvContent: '',
      errorMessage:
        error instanceof Error
          ? error.message
          : 'Failed to load subscriptions from local database for export.',
    };
  }

  const csvContent = generateSubscriptionsCsv(records);

  let fileUri: string;
  try {
    fileUri = await driver.writeCacheFileAsync(filename, csvContent);
  } catch (error) {
    return {
      status: 'error',
      filename,
      fileUri: null,
      recordCount: records.length,
      csvContent,
      errorMessage:
        error instanceof Error
          ? error.message
          : 'Unable to write CSV export file to device cache.',
    };
  }

  let sharingAvailable = false;
  try {
    sharingAvailable = await driver.isSharingAvailableAsync();
  } catch {
    sharingAvailable = false;
  }

  if (!sharingAvailable) {
    return {
      status: 'unavailable',
      filename,
      fileUri,
      recordCount: records.length,
      csvContent,
      errorMessage:
        'Native file sharing is not available on this device or simulator.',
    };
  }

  try {
    await driver.shareFileAsync(fileUri, {
      mimeType: 'text/csv',
      dialogTitle: 'Export SubTicker Subscriptions (CSV)',
      UTI: 'public.comma-separated-values-text',
    });

    return {
      status: 'shared',
      filename,
      fileUri,
      recordCount: records.length,
      csvContent,
      errorMessage: null,
    };
  } catch (error) {
    if (isUserCanceledShareError(error)) {
      return {
        status: 'canceled',
        filename,
        fileUri,
        recordCount: records.length,
        csvContent,
        errorMessage: null,
      };
    }

    return {
      status: 'error',
      filename,
      fileUri,
      recordCount: records.length,
      csvContent,
      errorMessage:
        error instanceof Error
          ? error.message
          : 'Unable to open the share sheet for CSV export.',
    };
  } finally {
    try {
      await driver.deleteCacheFileAsync?.(fileUri);
    } catch {
      // Ignore best-effort cleanup errors
    }
  }
}
