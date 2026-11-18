import {
  CreateNotificationJobInput,
  NotificationJob,
  NotificationJobRow,
} from '../types';
import {
  isValidCalendarDate,
  SubscriptionValidationError,
} from '../utils/validation';
import { getDatabase, SQLitePrimitive } from './database';
import {
  DatabaseOperationError,
  DuplicateRecordError,
  generateId,
  mapRowToNotificationJob,
  SubscriptionNotFoundError,
} from './subscriptions';

export interface NotificationSettingsRow {
  id: number;
  reminders_enabled: number;
  default_reminder_days: number;
  notification_hour: number;
  notification_minute: number;
  permission_prompted: number;
  updated_at: string;
}

export interface NotificationSettings {
  remindersEnabled: boolean;
  defaultReminderDays: number;
  notificationHour: number;
  notificationMinute: number;
  permissionPrompted: boolean;
  updatedAt: string;
}

export interface UpdateNotificationSettingsInput {
  remindersEnabled?: boolean;
  defaultReminderDays?: number;
  notificationHour?: number;
  notificationMinute?: number;
  permissionPrompted?: boolean;
}

export interface PendingNotificationCancellation {
  notificationId: string;
  subscriptionId: string | null;
  createdAt: string;
}

const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  remindersEnabled: true,
  defaultReminderDays: 3,
  notificationHour: 9,
  notificationMinute: 0,
  permissionPrompted: false,
  updatedAt: '2026-11-18T00:00:00.000Z',
};

function mapRowToNotificationSettings(
  row: NotificationSettingsRow
): NotificationSettings {
  return {
    remindersEnabled: Number(row.reminders_enabled) === 1,
    defaultReminderDays: Number(row.default_reminder_days),
    notificationHour: Number(row.notification_hour),
    notificationMinute: Number(row.notification_minute),
    permissionPrompted: Number(row.permission_prompted) === 1,
    updatedAt: row.updated_at,
  };
}

/**
 * Reads global notification settings from SQLite.
 */
export async function getNotificationSettings(): Promise<NotificationSettings> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<NotificationSettingsRow>(
    'SELECT * FROM notification_settings WHERE id = 1;'
  );
  if (!row) {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
  return mapRowToNotificationSettings(row);
}

/**
 * Updates global notification settings in SQLite.
 */
export async function updateNotificationSettings(
  patch: UpdateNotificationSettingsInput
): Promise<NotificationSettings> {
  const db = await getDatabase();
  const current = await getNotificationSettings();

  const nextEnabled =
    patch.remindersEnabled !== undefined
      ? patch.remindersEnabled
      : current.remindersEnabled;
  const nextDays =
    patch.defaultReminderDays !== undefined
      ? patch.defaultReminderDays
      : current.defaultReminderDays;
  const nextHour =
    patch.notificationHour !== undefined
      ? patch.notificationHour
      : current.notificationHour;
  const nextMinute =
    patch.notificationMinute !== undefined
      ? patch.notificationMinute
      : current.notificationMinute;
  const nextPrompted =
    patch.permissionPrompted !== undefined
      ? patch.permissionPrompted
      : current.permissionPrompted;

  if (!Number.isSafeInteger(nextDays) || nextDays < 0 || nextDays > 365) {
    throw new SubscriptionValidationError(
      'defaultReminderDays must be a nonnegative integer',
      { defaultReminderDays: 'Invalid default reminder days' }
    );
  }
  if (!Number.isSafeInteger(nextHour) || nextHour < 0 || nextHour > 23) {
    throw new SubscriptionValidationError(
      'notificationHour must be between 0 and 23',
      { notificationHour: 'Invalid notification hour' }
    );
  }
  if (!Number.isSafeInteger(nextMinute) || nextMinute < 0 || nextMinute > 59) {
    throw new SubscriptionValidationError(
      'notificationMinute must be between 0 and 59',
      { notificationMinute: 'Invalid notification minute' }
    );
  }

  const nowIso = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO notification_settings (
      id,
      reminders_enabled,
      default_reminder_days,
      notification_hour,
      notification_minute,
      permission_prompted,
      updated_at
    ) VALUES (1, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      reminders_enabled = excluded.reminders_enabled,
      default_reminder_days = excluded.default_reminder_days,
      notification_hour = excluded.notification_hour,
      notification_minute = excluded.notification_minute,
      permission_prompted = excluded.permission_prompted,
      updated_at = excluded.updated_at;`,
    [
      nextEnabled ? 1 : 0,
      nextDays,
      nextHour,
      nextMinute,
      nextPrompted ? 1 : 0,
      nowIso,
    ]
  );

  return getNotificationSettings();
}

/**
 * Retrieves all persisted notification job records ordered by occurrence_date ascending.
 */
export async function getAllNotificationJobs(): Promise<NotificationJob[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<NotificationJobRow>(
    'SELECT * FROM notification_jobs ORDER BY occurrence_date ASC, id ASC;'
  );
  return rows.map(mapRowToNotificationJob);
}

/**
 * Retrieves scheduled notification jobs for a given subscription ID.
 */
export async function getNotificationJobsForSubscription(
  subscriptionId: string
): Promise<NotificationJob[]> {
  if (typeof subscriptionId !== 'string' || subscriptionId.trim().length === 0) {
    return [];
  }

  const db = await getDatabase();
  const rows = await db.getAllAsync<NotificationJobRow>(
    'SELECT * FROM notification_jobs WHERE subscription_id = ? ORDER BY occurrence_date ASC;',
    [subscriptionId.trim()]
  );
  return rows.map(mapRowToNotificationJob);
}

/**
 * Creates a notification job record linked to a subscription.
 * Enforces foreign key integrity and `(subscription_id, occurrence_date)` uniqueness.
 */
export async function createNotificationJob(
  input: CreateNotificationJobInput
): Promise<NotificationJob> {
  if (!input || typeof input !== 'object') {
    throw new SubscriptionValidationError('Invalid notification job input');
  }
  const subscriptionId =
    typeof input.subscriptionId === 'string' ? input.subscriptionId.trim() : '';
  const occurrenceDate =
    typeof input.occurrenceDate === 'string' ? input.occurrenceDate.trim() : '';
  const notificationId =
    typeof input.notificationId === 'string' ? input.notificationId.trim() : '';

  if (!subscriptionId) {
    throw new SubscriptionValidationError('subscriptionId is required', {
      subscriptionId: 'subscriptionId is required',
    });
  }
  if (!isValidCalendarDate(occurrenceDate)) {
    throw new SubscriptionValidationError(
      'occurrenceDate must be a valid YYYY-MM-DD calendar date',
      {
        occurrenceDate: 'occurrenceDate must be a valid YYYY-MM-DD calendar date',
      }
    );
  }
  if (!notificationId) {
    throw new SubscriptionValidationError('notificationId is required', {
      notificationId: 'notificationId is required',
    });
  }

  const id = input.id?.trim() || generateId();
  const scheduledAt = input.scheduledAt?.trim() || new Date().toISOString();
  const db = await getDatabase();

  let createdRow: NotificationJobRow | null = null;

  try {
    await db.withTransactionAsync(async () => {
      const params: SQLitePrimitive[] = [
        id,
        subscriptionId,
        occurrenceDate,
        notificationId,
        scheduledAt,
      ];

      await db.runAsync(
        `INSERT INTO notification_jobs (
          id,
          subscription_id,
          occurrence_date,
          notification_id,
          scheduled_at
        ) VALUES (?, ?, ?, ?, ?);`,
        params
      );

      createdRow = await db.getFirstAsync<NotificationJobRow>(
        'SELECT * FROM notification_jobs WHERE id = ?;',
        [id]
      );
    });
  } catch (error) {
    if (error instanceof Error && /UNIQUE constraint failed/i.test(error.message)) {
      throw new DuplicateRecordError(
        `Notification job already exists for subscription "${subscriptionId}" on ${occurrenceDate}`
      );
    }
    if (error instanceof Error && /FOREIGN KEY constraint failed/i.test(error.message)) {
      throw new SubscriptionNotFoundError(subscriptionId);
    }
    throw new DatabaseOperationError(
      error instanceof Error ? error.message : 'Failed to create notification job',
      error
    );
  }

  if (!createdRow) {
    throw new DatabaseOperationError('Failed to read created notification job');
  }

  return mapRowToNotificationJob(createdRow);
}

/**
 * Deletes a single notification job by its primary key `id`.
 */
export async function deleteNotificationJobById(id: string): Promise<boolean> {
  if (typeof id !== 'string' || id.trim().length === 0) {
    return false;
  }
  const db = await getDatabase();
  const res = await db.runAsync('DELETE FROM notification_jobs WHERE id = ?;', [
    id.trim(),
  ]);
  return res.changes > 0;
}

/**
 * Deletes a notification job by its OS `notification_id`.
 */
export async function deleteNotificationJobByNotificationId(
  notificationId: string
): Promise<boolean> {
  if (typeof notificationId !== 'string' || notificationId.trim().length === 0) {
    return false;
  }
  const db = await getDatabase();
  const res = await db.runAsync(
    'DELETE FROM notification_jobs WHERE notification_id = ?;',
    [notificationId.trim()]
  );
  return res.changes > 0;
}

/**
 * Deletes all notification jobs for a given subscription ID.
 */
export async function deleteNotificationJobsForSubscription(
  subscriptionId: string
): Promise<number> {
  if (typeof subscriptionId !== 'string' || subscriptionId.trim().length === 0) {
    return 0;
  }
  const db = await getDatabase();
  const res = await db.runAsync(
    'DELETE FROM notification_jobs WHERE subscription_id = ?;',
    [subscriptionId.trim()]
  );
  return res.changes;
}

/**
 * Records an OS notification identifier whose cancellation failed so it can be retried
 * during the next reconciliation pass (even if its parent subscription was deleted).
 */
export async function enqueuePendingNotificationCancellation(
  notificationId: string,
  subscriptionId?: string | null
): Promise<void> {
  if (typeof notificationId !== 'string' || !notificationId.trim()) {
    return;
  }
  const db = await getDatabase();
  await db.runAsync(
    `INSERT OR IGNORE INTO pending_notification_cancellations (
      notification_id,
      subscription_id,
      created_at
    ) VALUES (?, ?, ?);`,
    [notificationId.trim(), subscriptionId ?? null, new Date().toISOString()]
  );
}

/**
 * Lists all queued OS notification IDs awaiting retry cancellation.
 */
export async function getPendingNotificationCancellations(): Promise<
  PendingNotificationCancellation[]
> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    notification_id: string;
    subscription_id: string | null;
    created_at: string;
  }>(
    'SELECT * FROM pending_notification_cancellations ORDER BY created_at ASC;'
  );
  return rows.map((row) => ({
    notificationId: row.notification_id,
    subscriptionId: row.subscription_id,
    createdAt: row.created_at,
  }));
}

/**
 * Removes a notification ID from the pending cancellation retry queue once OS cancellation succeeds.
 */
export async function removePendingNotificationCancellation(
  notificationId: string
): Promise<void> {
  if (typeof notificationId !== 'string' || !notificationId.trim()) {
    return;
  }
  const db = await getDatabase();
  await db.runAsync(
    'DELETE FROM pending_notification_cancellations WHERE notification_id = ?;',
    [notificationId.trim()]
  );
}
