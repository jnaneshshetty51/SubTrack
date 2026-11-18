import {
  createNotificationJob,
  deleteNotificationJobById,
  enqueuePendingNotificationCancellation,
  getAllNotificationJobs,
  getNotificationJobsForSubscription,
  getNotificationSettings,
  getPendingNotificationCancellations,
  NotificationSettings,
  removePendingNotificationCancellation,
} from '../db/notificationJobs';
import { getAllSubscriptions } from '../db/subscriptions';
import { NotificationJob, Subscription } from '../types';
import {
  addCalendarDays,
  getTodayCalendarDateString,
  parseCalendarDate,
} from '../utils/date';
import {
  buildRenewalNotificationContent,
  getNotificationDriver,
  NOTIFICATION_SOURCE_TAG,
  RenewalNotificationPayloadData,
} from './notifications';
import { getRenewalOccurrences } from './renewal';

export const ROLLING_SCHEDULE_WINDOW_DAYS = 90;
export const MAX_PENDING_NOTIFICATIONS = 48;

export interface DesiredReminderOccurrence {
  key: string; // `${subscriptionId}::${occurrenceDate}`
  subscriptionId: string;
  occurrenceDate: string;
  reminderDate: string;
  reminderDays: number;
  triggerDate: Date;
  triggerIso: string;
  title: string;
  body: string;
  data: RenewalNotificationPayloadData;
}

export interface ReconciliationResult {
  scheduledCount: number;
  canceledCount: number;
  keptCount: number;
  activeJobCount: number;
  skippedReason:
    | null
    | 'reminders_disabled'
    | 'permission_not_granted';
  errors: string[];
}

export function makeReminderKey(
  subscriptionId: string,
  occurrenceDate: string
): string {
  return `${subscriptionId}::${occurrenceDate}`;
}

/**
 * Constructs a local `Date` at `hour:minute:00.000` on the given `YYYY-MM-DD` calendar date.
 */
export function buildLocalReminderTriggerDate(
  reminderDateStr: string,
  hour = 9,
  minute = 0
): Date | null {
  const parsed = parseCalendarDate(reminderDateStr);
  if (!parsed) {
    return null;
  }
  return new Date(
    parsed.year,
    parsed.month - 1,
    parsed.day,
    hour,
    minute,
    0,
    0
  );
}

/**
 * Computes the desired, capped list of future renewal reminder occurrences
 * within the rolling 90-day window across all active subscriptions.
 *
 * - Uses Phase 6 `getRenewalOccurrences` recurrence engine.
 * - Per-subscription `reminder_days` takes precedence over `settings.defaultReminderDays`.
 * - Skips any trigger timestamp `<= now.getTime()`.
 * - Sorts nearest reminders first and caps at `maxPendingLimit` (default 48).
 */
export function calculateDesiredReminders(
  subscriptions: ReadonlyArray<Subscription>,
  settings: Pick<
    NotificationSettings,
    | 'remindersEnabled'
    | 'defaultReminderDays'
    | 'notificationHour'
    | 'notificationMinute'
  >,
  options: {
    now?: Date;
    windowDays?: number;
    maxPendingLimit?: number;
  } = {}
): DesiredReminderOccurrence[] {
  if (!settings.remindersEnabled) {
    return [];
  }

  const now = options.now ?? new Date();
  const windowDays = options.windowDays ?? ROLLING_SCHEDULE_WINDOW_DAYS;
  const maxPendingLimit = options.maxPendingLimit ?? MAX_PENDING_NOTIFICATIONS;

  const todayDateStr = getTodayCalendarDateString(now);
  const windowEndDateStr = addCalendarDays(todayDateStr, windowDays);
  const nowMs = now.getTime();

  const candidates: DesiredReminderOccurrence[] = [];
  const seenKeys = new Set<string>();

  for (const sub of subscriptions) {
    if (sub.status !== 'active') {
      continue;
    }

    const effectiveReminderDays =
      typeof sub.reminder_days === 'number' && sub.reminder_days >= 0
        ? sub.reminder_days
        : typeof sub.reminderDays === 'number' && sub.reminderDays >= 0
        ? sub.reminderDays
        : settings.defaultReminderDays;

    let occurrences: string[] = [];
    try {
      occurrences = getRenewalOccurrences(sub, todayDateStr, windowEndDateStr);
    } catch {
      continue;
    }

    for (const occurrenceDate of occurrences) {
      const key = makeReminderKey(sub.id, occurrenceDate);
      if (seenKeys.has(key)) {
        continue;
      }

      const reminderDate = addCalendarDays(
        occurrenceDate,
        -effectiveReminderDays
      );
      const triggerDate = buildLocalReminderTriggerDate(
        reminderDate,
        settings.notificationHour,
        settings.notificationMinute
      );

      if (!triggerDate) {
        continue;
      }

      // Skip reminder triggers that are already in the past
      if (triggerDate.getTime() <= nowMs) {
        continue;
      }

      seenKeys.add(key);
      const content = buildRenewalNotificationContent(
        sub,
        occurrenceDate,
        reminderDate,
        effectiveReminderDays
      );

      candidates.push({
        key,
        subscriptionId: sub.id,
        occurrenceDate,
        reminderDate,
        reminderDays: effectiveReminderDays,
        triggerDate,
        triggerIso: triggerDate.toISOString(),
        title: content.title,
        body: content.body,
        data: content.data,
      });
    }
  }

  // Deterministic priority: schedule nearest reminders first
  candidates.sort((a, b) => {
    const timeDiff = a.triggerDate.getTime() - b.triggerDate.getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    const occCmp = a.occurrenceDate.localeCompare(b.occurrenceDate);
    if (occCmp !== 0) {
      return occCmp;
    }
    return a.subscriptionId.localeCompare(b.subscriptionId);
  });

  return maxPendingLimit > 0
    ? candidates.slice(0, maxPendingLimit)
    : candidates;
}

/**
 * Cancels all OS notifications associated with a subscription BEFORE the subscription
 * is deleted from SQLite. If OS cancellation fails for any notification, records its
 * `notification_id` in `pending_notification_cancellations` so it can be retried safely.
 */
export async function cancelNotificationsForSubscriptionBeforeDelete(
  subscriptionId: string
): Promise<{ canceledCount: number; errors: string[] }> {
  const driver = getNotificationDriver();
  const errors: string[] = [];
  let canceledCount = 0;

  try {
    const jobs = await getNotificationJobsForSubscription(subscriptionId);
    for (const job of jobs) {
      try {
        await driver.cancelScheduledNotificationAsync(job.notification_id);
        await deleteNotificationJobById(job.id);
        canceledCount += 1;
      } catch (err) {
        errors.push(
          err instanceof Error
            ? err.message
            : `Failed to cancel notification ${job.notification_id}`
        );
        await enqueuePendingNotificationCancellation(
          job.notification_id,
          subscriptionId
        );
      }
    }
  } catch (err) {
    errors.push(
      err instanceof Error
        ? err.message
        : 'Failed to read notification jobs before deletion'
    );
  }

  return { canceledCount, errors };
}

/**
 * Cancels all SubTrack-owned pending OS notifications before a full local data reset.
 * Preserves non-SubTrack OS notifications. If any OS cancellation fails, records the
 * `notification_id` in `pending_notification_cancellations` for retry.
 */
export async function cancelAllSubTrackNotificationsBeforeReset(): Promise<{
  canceledCount: number;
  errors: string[];
}> {
  const driver = getNotificationDriver();
  const errors: string[] = [];
  let canceledCount = 0;

  try {
    const [existingJobs, pendingCancellations, osPending] = await Promise.all([
      getAllNotificationJobs(),
      getPendingNotificationCancellations(),
      driver.getAllScheduledNotificationsAsync(),
    ]);

    const knownJobIds = new Set(existingJobs.map((job) => job.notification_id));
    const pendingRetryIds = new Set(
      pendingCancellations.map((item) => item.notificationId)
    );
    const idsToCancel = new Set<string>([...knownJobIds, ...pendingRetryIds]);

    for (const req of osPending) {
      if (
        req.data?.source === NOTIFICATION_SOURCE_TAG ||
        knownJobIds.has(req.identifier)
      ) {
        idsToCancel.add(req.identifier);
      }
    }

    for (const notifId of idsToCancel) {
      try {
        await driver.cancelScheduledNotificationAsync(notifId);
        await removePendingNotificationCancellation(notifId);
        canceledCount += 1;
      } catch (err) {
        errors.push(
          err instanceof Error
            ? err.message
            : `Failed to cancel notification ${notifId}`
        );
        await enqueuePendingNotificationCancellation(notifId, null);
      }
    }
  } catch (err) {
    errors.push(
      err instanceof Error
        ? err.message
        : 'Failed to cancel SubTrack notifications before reset'
    );
  }

  return { canceledCount, errors };
}

let activeReconciliationPromise: Promise<ReconciliationResult> | null = null;

async function executeReconciliationPass(options: {
  now?: Date;
  maxPendingLimit?: number;
  windowDays?: number;
}): Promise<ReconciliationResult> {
  const driver = getNotificationDriver();
  const errors: string[] = [];
  let scheduledCount = 0;
  let canceledCount = 0;
  let keptCount = 0;

  try {
    // 1. Drain any previously failed OS cancellations
    const pendingCancellations = await getPendingNotificationCancellations();
    for (const item of pendingCancellations) {
      try {
        await driver.cancelScheduledNotificationAsync(item.notificationId);
        await removePendingNotificationCancellation(item.notificationId);
        canceledCount += 1;
      } catch (err) {
        errors.push(
          err instanceof Error
            ? err.message
            : `Retry cancel failed for ${item.notificationId}`
        );
      }
    }

    // 2. Read settings, permissions, existing DB jobs, and pending OS notifications
    const [settings, permission, existingJobs, osPending] = await Promise.all([
      getNotificationSettings(),
      driver.getPermissionsAsync(),
      getAllNotificationJobs(),
      driver.getAllScheduledNotificationsAsync(),
    ]);

    const osPendingById = new Map(
      osPending.map((item) => [item.identifier, item])
    );
    const knownJobNotificationIds = new Set(
      existingJobs.map((job) => job.notification_id)
    );

    // Filter OS pending notifications to only those owned by SubTrack
    const subtrackOsIds = new Set<string>();
    for (const req of osPending) {
      if (
        req.data?.source === NOTIFICATION_SOURCE_TAG ||
        knownJobNotificationIds.has(req.identifier)
      ) {
        subtrackOsIds.add(req.identifier);
      }
    }

    // 3. If reminders are disabled or permission is not granted, cancel all SubTrack notifications
    if (!settings.remindersEnabled || !permission.granted) {
      const idsToCancel = new Set<string>([
        ...knownJobNotificationIds,
        ...subtrackOsIds,
      ]);

      for (const notifId of idsToCancel) {
        try {
          await driver.cancelScheduledNotificationAsync(notifId);
          canceledCount += 1;
        } catch (err) {
          errors.push(
            err instanceof Error
              ? err.message
              : `Failed to cancel notification ${notifId}`
          );
          await enqueuePendingNotificationCancellation(notifId, null);
        }
      }

      for (const job of existingJobs) {
        try {
          await deleteNotificationJobById(job.id);
        } catch (err) {
          errors.push(
            err instanceof Error
              ? err.message
              : `Failed to remove job ${job.id}`
          );
        }
      }

      return {
        scheduledCount: 0,
        canceledCount,
        keptCount: 0,
        activeJobCount: 0,
        skippedReason: !settings.remindersEnabled
          ? 'reminders_disabled'
          : 'permission_not_granted',
        errors,
      };
    }

    // 4. Read subscriptions and compute desired reminder occurrences
    const subscriptions = await getAllSubscriptions();
    const desiredList = calculateDesiredReminders(subscriptions, settings, {
      now: options.now,
      windowDays: options.windowDays,
      maxPendingLimit: options.maxPendingLimit,
    });

    const desiredByKey = new Map<string, DesiredReminderOccurrence>(
      desiredList.map((item) => [item.key, item])
    );

    const validKeptByKey = new Map<string, NotificationJob>();
    const validKeptNotifIds = new Set<string>();
    const handledStaleNotifIds = new Set<string>();

    // 5. Identify valid vs stale DB jobs
    for (const job of existingJobs) {
      const key = makeReminderKey(job.subscription_id, job.occurrence_date);
      const desired = desiredByKey.get(key);
      const existsInOs = osPendingById.has(job.notification_id);
      const triggerMatches =
        desired !== undefined && job.scheduled_at === desired.triggerIso;

      if (desired && existsInOs && triggerMatches && !validKeptByKey.has(key)) {
        validKeptByKey.set(key, job);
        validKeptNotifIds.add(job.notification_id);
        keptCount += 1;
      } else {
        // Stale or mismatched job -> cancel in OS and delete from DB
        handledStaleNotifIds.add(job.notification_id);
        try {
          await driver.cancelScheduledNotificationAsync(job.notification_id);
          canceledCount += 1;
        } catch (err) {
          errors.push(
            err instanceof Error
              ? err.message
              : `Failed to cancel stale notification ${job.notification_id}`
          );
          await enqueuePendingNotificationCancellation(
            job.notification_id,
            job.subscription_id
          );
        }

        try {
          await deleteNotificationJobById(job.id);
        } catch (err) {
          errors.push(
            err instanceof Error
              ? err.message
              : `Failed to delete stale job ${job.id}`
          );
        }
      }
    }

    // 6. Cancel any orphaned SubTrack notifications in the OS not tracked in validKeptNotifIds
    for (const osNotifId of subtrackOsIds) {
      if (
        !validKeptNotifIds.has(osNotifId) &&
        !handledStaleNotifIds.has(osNotifId)
      ) {
        try {
          await driver.cancelScheduledNotificationAsync(osNotifId);
          canceledCount += 1;
        } catch (err) {
          errors.push(
            err instanceof Error
              ? err.message
              : `Failed to cancel orphaned notification ${osNotifId}`
          );
          await enqueuePendingNotificationCancellation(osNotifId, null);
        }
      }
    }

    // 7. Schedule missing desired notifications and persist job records
    for (const desired of desiredList) {
      if (validKeptByKey.has(desired.key)) {
        continue;
      }

      let scheduledNotifId: string | null = null;
      try {
        scheduledNotifId = await driver.scheduleNotificationAsync({
          title: desired.title,
          body: desired.body,
          triggerDate: desired.triggerDate,
          data: desired.data,
        });
      } catch (err) {
        errors.push(
          err instanceof Error
            ? err.message
            : `Failed to schedule reminder for ${desired.subscriptionId} on ${desired.occurrenceDate}`
        );
        continue;
      }

      try {
        const createdJob = await createNotificationJob({
          subscriptionId: desired.subscriptionId,
          occurrenceDate: desired.occurrenceDate,
          notificationId: scheduledNotifId,
          scheduledAt: desired.triggerIso,
        });
        validKeptByKey.set(desired.key, createdJob);
        scheduledCount += 1;
      } catch (err) {
        errors.push(
          err instanceof Error
            ? err.message
            : `Failed to persist notification job for ${desired.subscriptionId}`
        );
        // Roll back the OS notification so we don't leave an untracked notification
        try {
          await driver.cancelScheduledNotificationAsync(scheduledNotifId);
        } catch {
          await enqueuePendingNotificationCancellation(
            scheduledNotifId,
            desired.subscriptionId
          );
        }
      }
    }

    return {
      scheduledCount,
      canceledCount,
      keptCount,
      activeJobCount: validKeptByKey.size,
      skippedReason: null,
      errors,
    };
  } catch (err) {
    errors.push(
      err instanceof Error ? err.message : 'Notification reconciliation failed'
    );
    return {
      scheduledCount,
      canceledCount,
      keptCount,
      activeJobCount: keptCount + scheduledCount,
      skippedReason: null,
      errors,
    };
  }
}

/**
 * Reconciles desired renewal reminders against SQLite `notification_jobs` and pending OS notifications.
 * Safe to call repeatedly; concurrent invocations share the active pass and then run a follow-up if needed.
 */
export async function reconcileScheduledNotifications(
  options: {
    now?: Date;
    maxPendingLimit?: number;
    windowDays?: number;
  } = {}
): Promise<ReconciliationResult> {
  if (activeReconciliationPromise) {
    await activeReconciliationPromise;
  }

  const passPromise = executeReconciliationPass(options);
  activeReconciliationPromise = passPromise;

  try {
    return await passPromise;
  } finally {
    if (activeReconciliationPromise === passPromise) {
      activeReconciliationPromise = null;
    }
  }
}
