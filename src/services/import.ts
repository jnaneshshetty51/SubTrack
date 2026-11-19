import {
  createSubscription,
  DuplicateRecordError,
} from '../db/subscriptions';
import {
  BillingUnit,
  CreateSubscriptionInput,
  CurrencyCode,
  SubscriptionCategory,
  SubscriptionStatus,
} from '../types';
import { validateCreateSubscriptionInput } from '../utils/validation';

export interface CsvImportRowResult {
  importedCount: number;
  skippedDuplicateCount: number;
  invalidRowCount: number;
  errors: string[];
}

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, escaped quotes (`""`),
 * embedded commas, and multiline values across both CRLF and LF line endings.
 */
export function parseCsvRows(csvContent: string): string[][] {
  const input = csvContent.replace(/^\uFEFF/, ''); // Strip optional UTF-8 BOM
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

/**
 * Reverses the single-quote formula-injection neutralization prefix added during CSV export.
 */
function unescapeFormulaPrefix(value: string): string {
  if (
    value.length >= 2 &&
    value[0] === "'" &&
    ['=', '+', '-', '@', '\t', '\r'].includes(value[1])
  ) {
    return value.slice(1);
  }
  return value;
}

/**
 * Parses a SubTrack CSV backup string into validated `CreateSubscriptionInput` records.
 */
export function parseSubscriptionsCsv(csvContent: string): {
  records: CreateSubscriptionInput[];
  invalidRowCount: number;
  errors: string[];
} {
  const rows = parseCsvRows(csvContent);
  if (rows.length < 2) {
    return {
      records: [],
      invalidRowCount: 0,
      errors:
        rows.length === 0
          ? ['CSV content is empty.']
          : [],
    };
  }

  const headerMap = new Map<string, number>();
  rows[0].forEach((col, idx) => {
    headerMap.set(col.trim().toLowerCase(), idx);
  });

  const requiredCols = ['name', 'amount', 'category', 'billing_unit', 'next_renewal_date'];
  const missingCols = requiredCols.filter((c) => !headerMap.has(c));
  if (missingCols.length > 0) {
    return {
      records: [],
      invalidRowCount: rows.length - 1,
      errors: [`Missing required CSV columns: ${missingCols.join(', ')}`],
    };
  }

  const getCell = (row: string[], colName: string): string => {
    const idx = headerMap.get(colName);
    if (idx === undefined || idx >= row.length) {
      return '';
    }
    return unescapeFormulaPrefix(row[idx]);
  };

  const records: CreateSubscriptionInput[] = [];
  const errors: string[] = [];
  let invalidRowCount = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    try {
      const id = getCell(row, 'id').trim();
      const name = getCell(row, 'name').trim();
      const category = getCell(row, 'category').trim() as SubscriptionCategory;
      const amount = getCell(row, 'amount').trim();
      const currency = (getCell(row, 'currency').trim().toUpperCase() ||
        'INR') as CurrencyCode;
      const intervalRaw = getCell(row, 'billing_interval').trim();
      const billingInterval = intervalRaw ? Number(intervalRaw) : 1;
      const billingUnit = getCell(row, 'billing_unit').trim() as BillingUnit;
      const nextRenewalDate = getCell(row, 'next_renewal_date').trim();
      const statusRaw = getCell(row, 'status').trim();
      const status = (statusRaw || 'active') as SubscriptionStatus;
      const reminderRaw = getCell(row, 'reminder_days').trim();
      const reminderDays = reminderRaw ? Number(reminderRaw) : 3;
      const cancellationNotes = getCell(row, 'cancellation_notes').trim() || null;
      const cancellationUrl = getCell(row, 'cancellation_url').trim() || null;

      const candidate: CreateSubscriptionInput = {
        ...(id ? { id } : {}),
        name,
        amount,
        currency,
        category,
        billingInterval,
        billingUnit,
        nextRenewalDate,
        status,
        reminderDays,
        cancellationNotes,
        cancellationUrl,
      };

      // Pre-validate before returning
      validateCreateSubscriptionInput(candidate);
      records.push(candidate);
    } catch (err) {
      invalidRowCount += 1;
      errors.push(
        `Row ${r + 1}: ${err instanceof Error ? err.message : 'Invalid row'}`
      );
    }
  }

  return { records, invalidRowCount, errors };
}

/**
 * Imports subscriptions from a SubTrack CSV backup string into SQLite.
 * Skips existing duplicate IDs safely without overwriting or failing the entire batch.
 */
export async function importSubscriptionsFromCsv(
  csvContent: string
): Promise<CsvImportRowResult> {
  const { records, invalidRowCount, errors } = parseSubscriptionsCsv(csvContent);
  let importedCount = 0;
  let skippedDuplicateCount = 0;
  const allErrors = [...errors];

  for (const record of records) {
    try {
      await createSubscription(record);
      importedCount += 1;
    } catch (err) {
      if (err instanceof DuplicateRecordError) {
        skippedDuplicateCount += 1;
      } else {
        allErrors.push(
          `Import failed for "${record.name}": ${
            err instanceof Error ? err.message : 'Database error'
          }`
        );
      }
    }
  }

  return {
    importedCount,
    skippedDuplicateCount,
    invalidRowCount,
    errors: allErrors,
  };
}
