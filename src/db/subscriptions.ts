import { cleanupCachedCsvExports } from '../services/export';
import {
  cancelAllSubTrackNotificationsBeforeReset,
  cancelNotificationsForSubscriptionBeforeDelete,
} from '../services/notificationScheduler';
import {
  CreateSubscriptionInput,
  NotificationJob,
  NotificationJobRow,
  Subscription,
  SubscriptionRow,
  SubscriptionStatus,
  UpdateSubscriptionInput,
} from '../types';
import {
  daysToReminderPreference,
  intervalAndUnitToBillingCycle,
  isValidCalendarDate,
  isValidSubscriptionStatus,
  minorUnitsToMajorAmount,
  stepAnchorRecurrenceDate,
  SubscriptionValidationError,
  validateCreateSubscriptionInput,
  validateUpdateSubscriptionInput,
} from '../utils';
import { getDatabase } from './database';

export class SubscriptionNotFoundError extends Error {
  public readonly subscriptionId: string;

  constructor(subscriptionId: string) {
    super(`Subscription not found: ${subscriptionId}`);
    this.name = 'SubscriptionNotFoundError';
    this.subscriptionId = subscriptionId;
  }
}

export class DuplicateRecordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DuplicateRecordError';
  }
}

export class DatabaseOperationError extends Error {
  public readonly causeError?: unknown;

  constructor(message: string, causeError?: unknown) {
    super(message);
    this.name = 'DatabaseOperationError';
    this.causeError = causeError;
  }
}

/**
 * Generates an RFC-4122 v4 UUID without external dependencies.
 */
export function generateId(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

/**
 * Produces a UTC ISO-8601 timestamp guaranteed to advance past `previousIso` if provided.
 */
function nextUtcTimestamp(previousIso?: string): string {
  const nowMs = Date.now();
  if (previousIso) {
    const prevMs = Date.parse(previousIso);
    if (!Number.isNaN(prevMs) && nowMs <= prevMs) {
      return new Date(prevMs + 1).toISOString();
    }
  }
  return new Date(nowMs).toISOString();
}

/**
 * Maps a raw SQLite `subscriptions` table row to the strongly typed `Subscription` domain model.
 */
export function mapRowToSubscription(row: SubscriptionRow): Subscription {
  const amountMinor = Number(row.amount_minor);
  const billingInterval = Number(row.billing_interval);
  const reminderDays = Number(row.reminder_days);
  const anchorDate = row.billing_anchor_date ?? row.next_renewal_date;

  return {
    id: row.id,
    name: row.name,
    amount_minor: amountMinor,
    amountMinor,
    amount: minorUnitsToMajorAmount(amountMinor),
    currency: row.currency,
    category: row.category,
    billing_interval: billingInterval,
    billingInterval,
    billing_unit: row.billing_unit,
    billingUnit: row.billing_unit,
    billingCycle: intervalAndUnitToBillingCycle(billingInterval, row.billing_unit),
    next_renewal_date: row.next_renewal_date,
    nextRenewalDate: row.next_renewal_date,
    billing_anchor_date: anchorDate,
    billingAnchorDate: anchorDate,
    status: row.status,
    reminder_days: reminderDays,
    reminderDays,
    reminderPreference: daysToReminderPreference(reminderDays),
    cancellation_notes: row.cancellation_notes ?? null,
    cancellationNotes: row.cancellation_notes ?? null,
    cancellation_url: row.cancellation_url ?? null,
    cancellationUrl: row.cancellation_url ?? null,
    created_at: row.created_at,
    createdAt: row.created_at,
    updated_at: row.updated_at,
    updatedAt: row.updated_at,
  };
}

export function mapRowToNotificationJob(row: NotificationJobRow): NotificationJob {
  return {
    id: row.id,
    subscription_id: row.subscription_id,
    subscriptionId: row.subscription_id,
    occurrence_date: row.occurrence_date,
    occurrenceDate: row.occurrence_date,
    notification_id: row.notification_id,
    notificationId: row.notification_id,
    scheduled_at: row.scheduled_at,
    scheduledAt: row.scheduled_at,
  };
}

/**
 * Creates and persists a new subscription record in SQLite.
 */
export async function createSubscription(
  input: CreateSubscriptionInput
): Promise<Subscription> {
  const validated = validateCreateSubscriptionInput(input);
  const db = await getDatabase();
  const id = validated.id ?? generateId();
  const timestamp = nextUtcTimestamp();

  let createdRow: SubscriptionRow | null = null;

  try {
    await db.withTransactionAsync(async () => {
      const existing = await db.getFirstAsync<{ id: string }>(
        'SELECT id FROM subscriptions WHERE id = ?;',
        [id]
      );
      if (existing) {
        throw new DuplicateRecordError(`Subscription with id "${id}" already exists`);
      }

      const rawAnchor =
        input.billingAnchorDate ??
        input.billing_anchor_date ??
        validated.next_renewal_date;
      const anchorDate = isValidCalendarDate(rawAnchor)
        ? rawAnchor
        : validated.next_renewal_date;

      await db.runAsync(
        `INSERT INTO subscriptions (
          id,
          name,
          amount_minor,
          currency,
          category,
          billing_interval,
          billing_unit,
          next_renewal_date,
          billing_anchor_date,
          status,
          reminder_days,
          cancellation_notes,
          cancellation_url,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          id,
          validated.name,
          validated.amount_minor,
          validated.currency,
          validated.category,
          validated.billing_interval,
          validated.billing_unit,
          validated.next_renewal_date,
          anchorDate,
          validated.status,
          validated.reminder_days,
          validated.cancellation_notes,
          validated.cancellation_url,
          timestamp,
          timestamp,
        ]
      );

      createdRow = await db.getFirstAsync<SubscriptionRow>(
        'SELECT * FROM subscriptions WHERE id = ?;',
        [id]
      );
    });
  } catch (error) {
    if (
      error instanceof DuplicateRecordError ||
      error instanceof SubscriptionValidationError
    ) {
      throw error;
    }
    if (error instanceof Error && /UNIQUE constraint failed/i.test(error.message)) {
      throw new DuplicateRecordError(`Subscription with id "${id}" already exists`);
    }
    throw new DatabaseOperationError(
      error instanceof Error ? error.message : 'Failed to create subscription',
      error
    );
  }

  if (!createdRow) {
    throw new DatabaseOperationError('Failed to read created subscription record');
  }

  return mapRowToSubscription(createdRow);
}

/**
 * Retrieves a single subscription by ID, or returns `null` if not found.
 */
export async function getSubscriptionById(id: string): Promise<Subscription | null> {
  if (typeof id !== 'string' || id.trim().length === 0) {
    return null;
  }

  const db = await getDatabase();
  const row = await db.getFirstAsync<SubscriptionRow>(
    'SELECT * FROM subscriptions WHERE id = ?;',
    [id.trim()]
  );

  return row ? mapRowToSubscription(row) : null;
}

/**
 * Retrieves all subscriptions ordered by next renewal date ascending, then created_at descending.
 */
export async function getAllSubscriptions(): Promise<Subscription[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SubscriptionRow>(
    'SELECT * FROM subscriptions ORDER BY next_renewal_date ASC, created_at DESC, id ASC;'
  );
  return rows.map(mapRowToSubscription);
}

/**
 * Retrieves subscriptions matching the specified status, ordered by next renewal date ascending.
 */
export async function getSubscriptionsByStatus(
  status: SubscriptionStatus
): Promise<Subscription[]> {
  if (!isValidSubscriptionStatus(status)) {
    throw new SubscriptionValidationError(`Unsupported subscription status: ${String(status)}`, {
      status: 'Unsupported subscription status',
    });
  }

  const db = await getDatabase();
  const rows = await db.getAllAsync<SubscriptionRow>(
    'SELECT * FROM subscriptions WHERE status = ? ORDER BY next_renewal_date ASC, created_at DESC, id ASC;',
    [status]
  );
  return rows.map(mapRowToSubscription);
}

/**
 * Retrieves active subscriptions sorted by earliest `next_renewal_date`.
 * Excludes paused and archived records.
 */
export async function getUpcomingSubscriptions(limit = 10): Promise<Subscription[]> {
  if (
    typeof limit !== 'number' ||
    !Number.isFinite(limit) ||
    !Number.isSafeInteger(limit) ||
    limit <= 0
  ) {
    throw new SubscriptionValidationError('Limit must be a positive integer', {
      limit: 'Limit must be a positive integer',
    });
  }

  const db = await getDatabase();
  const rows = await db.getAllAsync<SubscriptionRow>(
    `SELECT * FROM subscriptions
     WHERE status = 'active'
     ORDER BY next_renewal_date ASC, created_at ASC, id ASC
     LIMIT ?;`,
    [limit]
  );
  return rows.map(mapRowToSubscription);
}

/**
 * Updates an existing subscription atomically.
 * Distinguishes omitted fields (undefined) from explicitly cleared nullable fields (null or '').
 * Throws SubscriptionNotFoundError if the record does not exist.
 */
export async function updateSubscription(
  id: string,
  input: UpdateSubscriptionInput
): Promise<Subscription> {
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new SubscriptionNotFoundError(String(id));
  }
  const normalizedId = id.trim();
  const validated = validateUpdateSubscriptionInput(input);
  const db = await getDatabase();

  let updatedRow: SubscriptionRow | null = null;

  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<SubscriptionRow>(
      'SELECT * FROM subscriptions WHERE id = ?;',
      [normalizedId]
    );
    if (!existing) {
      throw new SubscriptionNotFoundError(normalizedId);
    }

    const nextName = validated.name !== undefined ? validated.name : existing.name;
    const nextAmountMinor =
      validated.amount_minor !== undefined ? validated.amount_minor : existing.amount_minor;
    const nextCurrency =
      validated.currency !== undefined ? validated.currency : existing.currency;
    const nextCategory =
      validated.category !== undefined ? validated.category : existing.category;
    const nextInterval =
      validated.billing_interval !== undefined
        ? validated.billing_interval
        : existing.billing_interval;
    const nextUnit =
      validated.billing_unit !== undefined ? validated.billing_unit : existing.billing_unit;
    const nextRenewalDate =
      validated.next_renewal_date !== undefined
        ? validated.next_renewal_date
        : existing.next_renewal_date;

    const explicitAnchor =
      input.billingAnchorDate ?? input.billing_anchor_date;
    const nextAnchorDate =
      explicitAnchor && isValidCalendarDate(explicitAnchor)
        ? explicitAnchor
        : validated.next_renewal_date !== undefined &&
          validated.next_renewal_date !== existing.next_renewal_date
        ? validated.next_renewal_date
        : existing.billing_anchor_date ?? existing.next_renewal_date;

    const nextStatus = validated.status !== undefined ? validated.status : existing.status;
    const nextReminderDays =
      validated.reminder_days !== undefined
        ? validated.reminder_days
        : existing.reminder_days;

    const nextCancellationNotes = validated.hasCancellationNotes
      ? validated.cancellation_notes ?? null
      : existing.cancellation_notes;

    const nextCancellationUrl = validated.hasCancellationUrl
      ? validated.cancellation_url ?? null
      : existing.cancellation_url;

    const nextUpdatedAt = nextUtcTimestamp(existing.updated_at);

    await db.runAsync(
      `UPDATE subscriptions
       SET name = ?,
           amount_minor = ?,
           currency = ?,
           category = ?,
           billing_interval = ?,
           billing_unit = ?,
           next_renewal_date = ?,
           billing_anchor_date = ?,
           status = ?,
           reminder_days = ?,
           cancellation_notes = ?,
           cancellation_url = ?,
           updated_at = ?
       WHERE id = ?;`,
      [
        nextName,
        nextAmountMinor,
        nextCurrency,
        nextCategory,
        nextInterval,
        nextUnit,
        nextRenewalDate,
        nextAnchorDate,
        nextStatus,
        nextReminderDays,
        nextCancellationNotes,
        nextCancellationUrl,
        nextUpdatedAt,
        normalizedId,
      ]
    );

    updatedRow = await db.getFirstAsync<SubscriptionRow>(
      'SELECT * FROM subscriptions WHERE id = ?;',
      [normalizedId]
    );
  });

  if (!updatedRow) {
    throw new SubscriptionNotFoundError(normalizedId);
  }

  return mapRowToSubscription(updatedRow);
}

/**
 * Transitions a subscription's status to `'paused'`.
 */
export async function pauseSubscription(id: string): Promise<Subscription> {
  return updateSubscription(id, { status: 'paused' });
}

/**
 * Transitions a subscription's status to `'active'`.
 */
export async function resumeSubscription(id: string): Promise<Subscription> {
  return updateSubscription(id, { status: 'active' });
}

/**
 * Transitions a subscription's status to `'archived'`.
 */
export async function archiveSubscription(id: string): Promise<Subscription> {
  return updateSubscription(id, { status: 'archived' });
}

/**
 * Restores an archived subscription while preserving all original fields.
 * Defaults to `'paused'` unless `'active'` is explicitly requested.
 */
export async function restoreSubscription(
  id: string,
  targetStatus: 'paused' | 'active' = 'paused'
): Promise<Subscription> {
  if (targetStatus !== 'paused' && targetStatus !== 'active') {
    throw new SubscriptionValidationError(
      `Invalid restore target status: ${String(targetStatus)}`,
      { status: 'Restore status must be paused or active' }
    );
  }
  return updateSubscription(id, { status: targetStatus });
}

/**
 * Advances a subscription's `next_renewal_date` by one billing cycle while preserving its
 * original `billing_anchor_date` (e.g., Jan 31 -> Feb 28 -> Mar 31, or Feb 29 -> Feb 28 -> Feb 29).
 */
export async function markSubscriptionPaidAndAdvance(
  id: string
): Promise<Subscription> {
  const existing = await getSubscriptionById(id);
  if (!existing) {
    throw new SubscriptionNotFoundError(String(id));
  }

  const currentDate = existing.next_renewal_date;
  const anchorDate =
    existing.billing_anchor_date &&
    isValidCalendarDate(existing.billing_anchor_date)
      ? existing.billing_anchor_date
      : currentDate;

  let nextDate = stepAnchorRecurrenceDate(
    anchorDate,
    existing.billing_interval,
    existing.billing_unit,
    1
  );

  let step = 1;
  while (nextDate <= currentDate && step < 1200) {
    step += 1;
    nextDate = stepAnchorRecurrenceDate(
      anchorDate,
      existing.billing_interval,
      existing.billing_unit,
      step
    );
  }

  return updateSubscription(existing.id, {
    nextRenewalDate: nextDate,
    billingAnchorDate: anchorDate,
  });
}

/**
 * Deletes a subscription by ID.
 * Returns `true` if a row was deleted, or `false` if no matching record existed.
 * Associated `notification_jobs` are automatically removed via `ON DELETE CASCADE`.
 */
export async function deleteSubscription(id: string): Promise<boolean> {
  if (typeof id !== 'string' || id.trim().length === 0) {
    return false;
  }

  const normalizedId = id.trim();
  const db = await getDatabase();

  // Cancel any scheduled OS notifications before deleting the subscription row
  // (preserving failed cancellations in pending_notification_cancellations for retry).
  await cancelNotificationsForSubscriptionBeforeDelete(normalizedId);

  const result = await db.runAsync('DELETE FROM subscriptions WHERE id = ?;', [
    normalizedId,
  ]);
  return result.changes > 0;
}

/**
 * Returns the count of subscriptions, optionally filtered by status.
 */
export async function getSubscriptionCount(status?: SubscriptionStatus): Promise<number> {
  const db = await getDatabase();

  if (status !== undefined) {
    if (!isValidSubscriptionStatus(status)) {
      throw new SubscriptionValidationError(
        `Unsupported subscription status: ${String(status)}`,
        {
          status: 'Unsupported subscription status',
        }
      );
    }

    const row = await db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) AS count FROM subscriptions WHERE status = ?;',
      [status]
    );
    return row ? Number(row.count) : 0;
  }

  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM subscriptions;'
  );
  return row ? Number(row.count) : 0;
}

export interface DeleteAllLocalDataResult {
  deletedSubscriptionsCount: number;
  deletedNotificationJobsCount: number;
  canceledNotificationsCount: number;
  errors: string[];
}

/**
 * Permanently deletes all subscription records and notification jobs from local SQLite
 * after canceling all SubTrack-owned pending OS notifications.
 * Preserves the SQLite database schema and table structure.
 */
export async function deleteAllLocalData(): Promise<DeleteAllLocalDataResult> {
  const db = await getDatabase();
  const { canceledCount, errors } =
    await cancelAllSubTrackNotificationsBeforeReset();

  let deletedSubscriptionsCount = 0;
  let deletedNotificationJobsCount = 0;

  try {
    await db.withTransactionAsync(async () => {
      const jobsResult = await db.runAsync('DELETE FROM notification_jobs;');
      deletedNotificationJobsCount = jobsResult.changes;

      const subsResult = await db.runAsync('DELETE FROM subscriptions;');
      deletedSubscriptionsCount = subsResult.changes;
    });
  } catch (error) {
    throw new DatabaseOperationError(
      error instanceof Error
        ? error.message
        : 'Failed to delete all local subscription data',
      error
    );
  }

  await cleanupCachedCsvExports();

  return {
    deletedSubscriptionsCount,
    deletedNotificationJobsCount,
    canceledNotificationsCount: canceledCount,
    errors,
  };
}

export {
  createNotificationJob,
  getNotificationJobsForSubscription,
} from './notificationJobs';
