import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  deriveNotificationDisplayStatus,
  requestNotificationPermission,
} from '../../services/notificationPermissions';
import {
  buildRenewalNotificationContent,
  NotificationPermissionResult,
  NotificationPlatformDriver,
  PendingOSNotification,
  resolveNotificationTapTarget,
  ScheduledOSNotificationInput,
  setNotificationDriverForTesting,
} from '../../services/notifications';
import {
  reconcileScheduledNotifications,
} from '../../services/notificationScheduler';
import {
  closeDatabase,
  DatabaseConnection,
  initializeDatabase,
  setDatabaseConnectionFactory,
  SQLitePrimitive,
  SQLiteRunResultInfo,
} from '../database';
import {
  getAllNotificationJobs,
  getNotificationSettings,
  getPendingNotificationCancellations,
  updateNotificationSettings,
} from '../notificationJobs';
import {
  archiveSubscription,
  createSubscription,
  deleteSubscription,
  pauseSubscription,
  updateSubscription,
} from '../subscriptions';

function createNodeSQLiteConnection(filename = ':memory:'): DatabaseConnection {
  const rawDb = new DatabaseSync(filename);
  let txDepth = 0;

  return {
    async execAsync(sql: string): Promise<void> {
      rawDb.exec(sql);
    },
    async runAsync(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<SQLiteRunResultInfo> {
      const stmt = rawDb.prepare(sql);
      const result = stmt.run(...params);
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },
    async getFirstAsync<T>(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<T | null> {
      const stmt = rawDb.prepare(sql);
      const row = stmt.get(...params) as T | undefined;
      return row ?? null;
    },
    async getAllAsync<T>(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<T[]> {
      const stmt = rawDb.prepare(sql);
      return stmt.all(...params) as T[];
    },
    async withTransactionAsync(task: () => Promise<void>): Promise<void> {
      txDepth += 1;
      const savepointName = `sp_${txDepth}`;
      if (txDepth === 1) {
        rawDb.exec('BEGIN;');
      } else {
        rawDb.exec(`SAVEPOINT ${savepointName};`);
      }

      try {
        await task();
        if (txDepth === 1) {
          rawDb.exec('COMMIT;');
        } else {
          rawDb.exec(`RELEASE SAVEPOINT ${savepointName};`);
        }
      } catch (err) {
        if (txDepth === 1) {
          rawDb.exec('ROLLBACK;');
        } else {
          rawDb.exec(`ROLLBACK TO SAVEPOINT ${savepointName};`);
          rawDb.exec(`RELEASE SAVEPOINT ${savepointName};`);
        }
        throw err;
      } finally {
        txDepth -= 1;
      }
    },
    async closeAsync(): Promise<void> {
      rawDb.close();
    },
  };
}

interface MockNotificationDriverController {
  driver: NotificationPlatformDriver;
  scheduledById: Map<string, ScheduledOSNotificationInput>;
  scheduleCalls: ScheduledOSNotificationInput[];
  cancelCalls: string[];
  requestPermissionCallCount: () => number;
  setPermission: (perm: NotificationPermissionResult) => void;
  setFailScheduleForSubId: (subId: string | null) => void;
  setFailCancel: (fail: boolean) => void;
}

function createMockNotificationDriver(
  initialPermission: NotificationPermissionResult = {
    status: 'granted',
    granted: true,
    canAskAgain: true,
  }
): MockNotificationDriverController {
  let currentPermission = initialPermission;
  let seq = 1;
  let reqPermCalls = 0;
  let failScheduleSubId: string | null = null;
  let failCancel = false;

  const scheduledById = new Map<string, ScheduledOSNotificationInput>();
  const scheduleCalls: ScheduledOSNotificationInput[] = [];
  const cancelCalls: string[] = [];

  const driver: NotificationPlatformDriver = {
    async ensureAndroidChannelAsync(): Promise<void> {
      // No-op in mock
    },
    async getPermissionsAsync(): Promise<NotificationPermissionResult> {
      return currentPermission;
    },
    async requestPermissionsAsync(): Promise<NotificationPermissionResult> {
      reqPermCalls += 1;
      return currentPermission;
    },
    async scheduleNotificationAsync(
      input: ScheduledOSNotificationInput
    ): Promise<string> {
      if (
        failScheduleSubId &&
        input.data.subscriptionId === failScheduleSubId
      ) {
        throw new Error(
          `Simulated OS schedule error for ${failScheduleSubId}`
        );
      }
      const id = `os-notif-${seq++}`;
      scheduledById.set(id, input);
      scheduleCalls.push(input);
      return id;
    },
    async cancelScheduledNotificationAsync(identifier: string): Promise<void> {
      cancelCalls.push(identifier);
      if (failCancel) {
        throw new Error(`Simulated OS cancel failure for ${identifier}`);
      }
      scheduledById.delete(identifier);
    },
    async getAllScheduledNotificationsAsync(): Promise<
      PendingOSNotification[]
    > {
      return Array.from(scheduledById.entries()).map(([identifier, item]) => ({
        identifier,
        data: item.data,
        triggerTimestampMs: item.triggerDate.getTime(),
      }));
    },
    async openSystemSettingsAsync(): Promise<boolean> {
      return true;
    },
  };

  return {
    driver,
    scheduledById,
    scheduleCalls,
    cancelCalls,
    requestPermissionCallCount: () => reqPermCalls,
    setPermission: (perm) => {
      currentPermission = perm;
    },
    setFailScheduleForSubId: (subId) => {
      failScheduleSubId = subId;
    },
    setFailCancel: (fail) => {
      failCancel = fail;
    },
  };
}

describe('SubTrack Phase 7 — Local Renewal Notifications & Reconciliation Tests', () => {
  // Reference local time: 2026-11-18 at 08:00:00 AM local time (before 9:00 AM)
  const REF_NOW = new Date(2026, 10, 18, 8, 0, 0, 0);
  let mockCtrl: MockNotificationDriverController;

  beforeEach(async () => {
    setDatabaseConnectionFactory(async () =>
      createNodeSQLiteConnection(':memory:')
    );
    await initializeDatabase();
    mockCtrl = createMockNotificationDriver();
    setNotificationDriverForTesting(mockCtrl.driver);
  });

  afterEach(async () => {
    setNotificationDriverForTesting(null);
    await closeDatabase();
  });

  it('1. Permission granted: reports Enabled status and schedules active reminders', async () => {
    const settings = await getNotificationSettings();
    const perm = await mockCtrl.driver.getPermissionsAsync();
    assert.equal(deriveNotificationDisplayStatus(settings, perm), 'Enabled');

    await createSubscription({
      name: 'Netflix',
      amountMinor: 64900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 3,
    });

    const res = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 20,
    });
    assert.equal(res.scheduledCount, 1);
    assert.equal(res.skippedReason, null);
    assert.equal(mockCtrl.scheduledById.size, 1);
  });

  it('2. Permission denied: reports Permission denied, skips scheduling, and does not repeatedly prompt after denial', async () => {
    mockCtrl.setPermission({
      status: 'denied',
      granted: false,
      canAskAgain: false,
    });

    const settings = await getNotificationSettings();
    const perm = await mockCtrl.driver.getPermissionsAsync();
    assert.equal(
      deriveNotificationDisplayStatus(settings, perm),
      'Permission denied'
    );

    // Calling requestNotificationPermission must NOT invoke native requestPermissionsAsync when canAskAgain=false
    await requestNotificationPermission();
    assert.equal(mockCtrl.requestPermissionCallCount(), 0);

    await createSubscription({
      name: 'Spotify',
      amountMinor: 11900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
    });

    const res = await reconcileScheduledNotifications({ now: REF_NOW });
    assert.equal(res.scheduledCount, 0);
    assert.equal(res.skippedReason, 'permission_not_granted');
  });

  it('3. Permission unavailable: reports Permission unavailable and keeps app operational', async () => {
    mockCtrl.setPermission({
      status: 'unavailable',
      granted: false,
      canAskAgain: false,
    });

    const settings = await getNotificationSettings();
    const perm = await mockCtrl.driver.getPermissionsAsync();
    assert.equal(
      deriveNotificationDisplayStatus(settings, perm),
      'Permission unavailable'
    );

    const res = await reconcileScheduledNotifications({ now: REF_NOW });
    assert.equal(res.scheduledCount, 0);
    assert.equal(res.skippedReason, 'permission_not_granted');
  });

  it('4. Global reminders disabled: cancels existing scheduled notifications and clears jobs', async () => {
    await createSubscription({
      name: 'Netflix',
      amountMinor: 64900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 3,
    });

    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });
    assert.equal(mockCtrl.scheduledById.size, 1);
    assert.equal((await getAllNotificationJobs()).length, 1);

    // Disable global reminders
    await updateNotificationSettings({ remindersEnabled: false });
    const res = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 20,
    });

    assert.equal(res.skippedReason, 'reminders_disabled');
    assert.equal(res.canceledCount, 1);
    assert.equal(mockCtrl.scheduledById.size, 0);
    assert.equal((await getAllNotificationJobs()).length, 0);
  });

  it('5. Active subscription scheduling: schedules at 9:00 AM local time on reminder date with exact copy', async () => {
    await createSubscription({
      name: 'Netflix',
      amountMinor: 64900, // ₹649
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 3, // Reminder on 2026-11-22 at 09:00 AM
    });

    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });
    assert.equal(mockCtrl.scheduleCalls.length, 1);

    const scheduled = mockCtrl.scheduleCalls[0];
    assert.equal(scheduled.title, 'Netflix renews in 3 days');
    assert.equal(
      scheduled.body,
      'Your ₹649 subscription is scheduled to renew on 25 November.'
    );
    assert.equal(scheduled.data.occurrenceDate, '2026-11-25');
    assert.equal(scheduled.data.reminderDate, '2026-11-22');
    assert.equal(scheduled.triggerDate.getFullYear(), 2026);
    assert.equal(scheduled.triggerDate.getMonth(), 10); // November (0-indexed)
    assert.equal(scheduled.triggerDate.getDate(), 22);
    assert.equal(scheduled.triggerDate.getHours(), 9);
    assert.equal(scheduled.triggerDate.getMinutes(), 0);
  });

  it('6. Paused subscription exclusion: pausing cancels scheduled reminders', async () => {
    const sub = await createSubscription({
      name: 'Apple Music',
      amountMinor: 9900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-28',
      reminderDays: 3,
      status: 'active',
    });

    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });
    assert.equal(mockCtrl.scheduledById.size, 1);

    await pauseSubscription(sub.id);
    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });

    assert.equal(mockCtrl.scheduledById.size, 0);
    assert.equal((await getAllNotificationJobs()).length, 0);
  });

  it('7. Archived subscription exclusion: archiving cancels scheduled reminders', async () => {
    const sub = await createSubscription({
      name: 'Cloud Backup',
      amountMinor: 21900,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-28',
      reminderDays: 3,
      status: 'active',
    });

    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });
    assert.equal(mockCtrl.scheduledById.size, 1);

    await archiveSubscription(sub.id);
    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });

    assert.equal(mockCtrl.scheduledById.size, 0);
    assert.equal((await getAllNotificationJobs()).length, 0);
  });

  it('8. Deleted subscription cancellation: cancels OS notifications before deleting from SQLite', async () => {
    const sub = await createSubscription({
      name: 'Delete Me Plan',
      amountMinor: 19900,
      category: 'utilities',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-28',
      reminderDays: 3,
    });

    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });
    assert.equal(mockCtrl.scheduledById.size, 1);

    await deleteSubscription(sub.id);

    // OS notification was canceled directly during deleteSubscription before cascade!
    assert.equal(mockCtrl.scheduledById.size, 0);
    assert.equal(mockCtrl.cancelCalls.length, 1);
    assert.equal((await getAllNotificationJobs()).length, 0);
  });

  it('9. Renewal date changes: reschedules reminder for the updated renewal date', async () => {
    const sub = await createSubscription({
      name: 'Date Change Plan',
      amountMinor: 49900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 3,
    });

    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 25 });
    assert.equal(mockCtrl.scheduledById.size, 1);

    // Change renewal date to 2026-11-30
    await updateSubscription(sub.id, { nextRenewalDate: '2026-11-30' });
    const res = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 25,
    });

    assert.equal(res.canceledCount, 1);
    assert.equal(res.scheduledCount, 1);
    const activeJobs = await getAllNotificationJobs();
    assert.equal(activeJobs.length, 1);
    assert.equal(activeJobs[0].occurrence_date, '2026-11-30');
  });

  it('10. Billing cycle changes: updates occurrences in rolling window when cycle changes from monthly to weekly', async () => {
    const sub = await createSubscription({
      name: 'Cycle Change Plan',
      amountMinor: 10000,
      category: 'fitness',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 1,
    });

    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });
    assert.equal((await getAllNotificationJobs()).length, 1);

    // Change to weekly: within 20 days of Nov 18 (up to Dec 8), Nov 25 and Dec 2 both occur!
    await updateSubscription(sub.id, {
      billingInterval: 1,
      billingUnit: 'week',
    });
    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });

    const jobs = await getAllNotificationJobs();
    assert.equal(jobs.length, 2);
    assert.deepEqual(
      jobs.map((j) => j.occurrence_date),
      ['2026-11-25', '2026-12-02']
    );
  });

  it('11. Reminder timing changes: reschedules when reminder_days changes from 3 days to 1 day', async () => {
    const sub = await createSubscription({
      name: 'Timing Change Plan',
      amountMinor: 29900,
      category: 'productivity',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 3, // Trigger: Nov 22 at 9:00 AM
    });

    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });
    const firstJob = (await getAllNotificationJobs())[0];

    // Update reminderDays to 1 day before (Trigger: Nov 24 at 9:00 AM)
    await updateSubscription(sub.id, { reminderDays: 1 });
    const res = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 20,
    });

    assert.equal(res.canceledCount, 1);
    assert.equal(res.scheduledCount, 1);
    const updatedJob = (await getAllNotificationJobs())[0];
    assert.notEqual(updatedJob.notification_id, firstJob.notification_id);
    assert.notEqual(updatedJob.scheduled_at, firstJob.scheduled_at);
  });

  it('12. Duplicate prevention: prevents duplicate reminder scheduling for the same subscription and occurrence', async () => {
    await createSubscription({
      name: 'Duplicate Guard Plan',
      amountMinor: 64900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 3,
    });

    await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 20,
    });

    const jobs = await getAllNotificationJobs();
    assert.equal(jobs.length, 1);
    assert.equal(mockCtrl.scheduledById.size, 1);
  });

  it('13. Reconciliation idempotency: repeated passes keep valid jobs untouched without canceling or rescheduling', async () => {
    await createSubscription({
      name: 'Idempotent Plan',
      amountMinor: 64900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 3,
    });

    const firstPass = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 20,
    });
    assert.equal(firstPass.scheduledCount, 1);
    assert.equal(firstPass.keptCount, 0);

    const secondPass = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 20,
    });
    assert.equal(secondPass.scheduledCount, 0);
    assert.equal(secondPass.canceledCount, 0);
    assert.equal(secondPass.keptCount, 1);
    assert.equal(mockCtrl.scheduleCalls.length, 1);
  });

  it('14. Past reminder trigger exclusion: skips reminder if 3-day-prior trigger time has already passed', async () => {
    // Renewal is tomorrow (2026-11-19), but reminderDays is 3 -> reminderDate was 2026-11-16 (in the past!)
    await createSubscription({
      name: 'Past Trigger Plan',
      amountMinor: 19900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-19',
      reminderDays: 3,
    });

    const res = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 10,
    });
    // Must skip the past Nov 16 trigger and not schedule anything in a 10-day window
    assert.equal(res.scheduledCount, 0);
    assert.equal(mockCtrl.scheduledById.size, 0);
  });

  it('15. Renewal due today: schedules same-day 9:00 AM reminder when current time is before 9:00 AM', async () => {
    const content = buildRenewalNotificationContent(
      {
        id: 'spotify-1',
        name: 'Spotify',
        amount_minor: 11900,
        amountMinor: 11900,
        amount: 119,
        currency: 'INR',
      },
      '2026-11-18',
      '2026-11-18',
      0
    );
    assert.equal(content.title, 'Spotify renews today');
    assert.equal(
      content.body,
      'Your ₹119 subscription is due for renewal today.'
    );

    await createSubscription({
      name: 'Spotify',
      amountMinor: 11900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-18',
      reminderDays: 0, // On renewal day
    });

    // REF_NOW is 2026-11-18 at 8:00 AM -> 9:00 AM today is still in the future!
    const res = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 10,
    });
    assert.equal(res.scheduledCount, 1);
    assert.equal(mockCtrl.scheduleCalls[0].title, 'Spotify renews today');

    // If current time is 10:00 AM on 2026-11-18 (after 9:00 AM), same-day trigger is in the past
    const afterNineAm = new Date(2026, 10, 18, 10, 0, 0, 0);
    const resAfter = await reconcileScheduledNotifications({
      now: afterNineAm,
      windowDays: 10,
    });
    assert.equal(resAfter.activeJobCount, 0);
  });

  it('16. Month-end recurrence reminders: schedules Jan 31, Feb 28, and Mar 31 occurrences in 90-day window', async () => {
    const janRefNow = new Date(2026, 0, 15, 8, 0, 0, 0); // 2026-01-15 08:00 AM
    await createSubscription({
      name: 'Month End Plan',
      amountMinor: 50000,
      category: 'utilities',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-01-31',
      reminderDays: 1,
    });

    await reconcileScheduledNotifications({ now: janRefNow, windowDays: 90 });
    const jobs = await getAllNotificationJobs();
    assert.deepEqual(
      jobs.map((j) => j.occurrence_date),
      ['2026-01-31', '2026-02-28', '2026-03-31']
    );
  });

  it('17. Leap-year recurrence reminders: schedules Feb 29 in a leap year (2024)', async () => {
    const leapRefNow = new Date(2024, 0, 15, 8, 0, 0, 0); // 2024-01-15 08:00 AM
    await createSubscription({
      name: 'Leap Year Plan',
      amountMinor: 50000,
      category: 'utilities',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2024-01-31',
      reminderDays: 1,
    });

    await reconcileScheduledNotifications({ now: leapRefNow, windowDays: 60 });
    const jobs = await getAllNotificationJobs();
    assert.deepEqual(
      jobs.map((j) => j.occurrence_date),
      ['2024-01-31', '2024-02-29']
    );
  });

  it('18. Multiple subscriptions: schedules and orders reminders across multiple active subscriptions', async () => {
    await createSubscription({
      name: 'Sub B',
      amountMinor: 30000,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-28',
      reminderDays: 1,
    });
    await createSubscription({
      name: 'Sub A',
      amountMinor: 20000,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-22',
      reminderDays: 1,
    });

    const res = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 20,
    });
    assert.equal(res.scheduledCount, 2);
    const jobs = await getAllNotificationJobs();
    assert.deepEqual(
      jobs.map((j) => j.occurrence_date),
      ['2026-11-22', '2026-11-28']
    );
  });

  it('19. Pending-notification cap: prioritizes nearest reminders first up to maxPendingLimit', async () => {
    await createSubscription({
      name: 'Later Sub',
      amountMinor: 30000,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-10',
      reminderDays: 1,
    });
    await createSubscription({
      name: 'Sooner Sub',
      amountMinor: 20000,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-22',
      reminderDays: 1,
    });
    await createSubscription({
      name: 'Middle Sub',
      amountMinor: 40000,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-28',
      reminderDays: 1,
    });

    // Cap at 2 pending notifications -> must pick Sooner Sub (Nov 22) and Middle Sub (Nov 28)
    const res = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 30,
      maxPendingLimit: 2,
    });

    assert.equal(res.scheduledCount, 2);
    assert.equal(res.activeJobCount, 2);
    const jobs = await getAllNotificationJobs();
    assert.deepEqual(
      jobs.map((j) => j.occurrence_date),
      ['2026-11-22', '2026-11-28']
    );
  });

  it('20. Partial scheduling failure: schedules remaining subscriptions when one fails', async () => {
    const failingSub = await createSubscription({
      name: 'Failing OS Sub',
      amountMinor: 19900,
      category: 'music',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-24',
      reminderDays: 1,
    });
    const healthySub = await createSubscription({
      name: 'Healthy OS Sub',
      amountMinor: 29900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-26',
      reminderDays: 1,
    });

    mockCtrl.setFailScheduleForSubId(failingSub.id);

    const res = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 20,
    });
    assert.equal(res.scheduledCount, 1);
    assert.equal(res.errors.length, 1);

    const jobs = await getAllNotificationJobs();
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].subscription_id, healthySub.id);
  });

  it('21. OS cancellation failure: queues failed cancellation ID and retries on next reconciliation', async () => {
    const sub = await createSubscription({
      name: 'Retry Cancel Plan',
      amountMinor: 39900,
      category: 'productivity',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 1,
    });

    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });
    assert.equal(mockCtrl.scheduledById.size, 1);

    // Simulate OS cancellation failing when subscription is deleted
    mockCtrl.setFailCancel(true);
    await deleteSubscription(sub.id);

    // Notification ID must be preserved in pending_notification_cancellations!
    const queued = await getPendingNotificationCancellations();
    assert.equal(queued.length, 1);

    // Next reconciliation pass succeeds when OS cancellation recovers
    mockCtrl.setFailCancel(false);
    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 20 });

    assert.equal((await getPendingNotificationCancellations()).length, 0);
    assert.equal(mockCtrl.scheduledById.size, 0);
  });

  it('22. Database persistence failure: rolls back newly scheduled OS notification if DB insert fails', async () => {
    const sub = await createSubscription({
      name: 'DB Rollback Plan',
      amountMinor: 49900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 1,
    });

    // Drop notification_jobs table to force createNotificationJob failure after OS schedule
    const db = await initializeDatabase();
    await db.execAsync('DROP TABLE notification_jobs;');

    // Note: getAllNotificationJobs will fail unless only INSERT fails; let's recreate with a failing trigger
    await db.execAsync(`
      CREATE TABLE notification_jobs (
        id TEXT PRIMARY KEY,
        subscription_id TEXT NOT NULL,
        occurrence_date TEXT NOT NULL,
        notification_id TEXT NOT NULL,
        scheduled_at TEXT NOT NULL
      );
      CREATE TRIGGER fail_job_insert BEFORE INSERT ON notification_jobs
      BEGIN
        SELECT RAISE(ABORT, 'Simulated DB job insert failure');
      END;
    `);

    const res = await reconcileScheduledNotifications({
      now: REF_NOW,
      windowDays: 20,
    });
    assert.equal(res.scheduledCount, 0);
    assert.ok(res.errors.length > 0);
    // The OS notification that was scheduled before the DB failure must have been rolled back/canceled!
    assert.equal(mockCtrl.scheduledById.size, 0);
    assert.ok(sub.id);
  });

  it('23. App foreground reconciliation: replenishes rolling window as time advances', async () => {
    await createSubscription({
      name: 'Monthly Replenish Plan',
      amountMinor: 29900,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
      reminderDays: 2,
    });

    // On Nov 18 with a 30-day window -> schedules Nov 25 occurrence
    await reconcileScheduledNotifications({ now: REF_NOW, windowDays: 30 });
    assert.equal((await getAllNotificationJobs()).length, 1);

    // Advance time to Nov 26 (after Nov 25 renewal) with 35-day window -> replenishes Dec 25 occurrence!
    const laterNow = new Date(2026, 10, 26, 10, 0, 0, 0);
    await reconcileScheduledNotifications({ now: laterNow, windowDays: 35 });

    const jobs = await getAllNotificationJobs();
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].occurrence_date, '2026-12-25');
  });

  it('24. Notification tap navigation: resolves valid subscription ID to /subscription/[id]', async () => {
    const sub = await createSubscription({
      name: 'Tap Target Plan',
      amountMinor: 64900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-11-25',
    });

    const target = await resolveNotificationTapTarget({
      source: 'subticker-renewal-reminder',
      subscriptionId: sub.id,
      occurrenceDate: '2026-11-25',
    });

    assert.equal(target.shouldNavigate, true);
    assert.equal(target.subscriptionFound, true);
    assert.equal(target.targetRoute, `/subscription/${sub.id}`);
  });

  it('25. Missing subscription navigation: handles deleted or nonexistent subscription IDs gracefully', async () => {
    const deletedTarget = await resolveNotificationTapTarget({
      source: 'subticker-renewal-reminder',
      subscriptionId: 'deleted-sub-id-999',
    });

    assert.equal(deletedTarget.shouldNavigate, true);
    assert.equal(deletedTarget.subscriptionFound, false);
    assert.equal(deletedTarget.targetRoute, '/(tabs)/subscriptions');

    const malformedTarget = await resolveNotificationTapTarget(null);
    assert.equal(malformedTarget.shouldNavigate, false);
    assert.equal(malformedTarget.targetRoute, null);
  });
});
