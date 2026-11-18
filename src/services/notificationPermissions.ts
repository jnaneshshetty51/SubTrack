import {
  getNotificationSettings,
  NotificationSettings,
  updateNotificationSettings,
} from '../db/notificationJobs';
import {
  getNotificationDriver,
  NotificationPermissionResult,
} from './notifications';

export type NotificationPermissionDisplayStatus =
  | 'Enabled'
  | 'Disabled'
  | 'Permission denied'
  | 'Permission unavailable';

/**
 * Queries the current OS notification permission status without prompting the user.
 */
export async function checkNotificationPermissionStatus(): Promise<NotificationPermissionResult> {
  return getNotificationDriver().getPermissionsAsync();
}

/**
 * Requests OS notification permission when the user enables reminders.
 * Does not repeatedly prompt if permission was already denied and `canAskAgain` is false.
 */
export async function requestNotificationPermission(): Promise<NotificationPermissionResult> {
  const driver = getNotificationDriver();
  const current = await driver.getPermissionsAsync();

  if (current.granted) {
    return current;
  }

  if (current.status === 'unavailable') {
    return current;
  }

  const settings = await getNotificationSettings();
  if (current.status === 'denied' && (!current.canAskAgain || settings.permissionPrompted)) {
    return current;
  }

  const requested = await driver.requestPermissionsAsync();
  await updateNotificationSettings({ permissionPrompted: true });
  return requested;
}

/**
 * Opens the operating system's application settings screen so the user can manage notification permissions.
 */
export async function openSystemNotificationSettings(): Promise<boolean> {
  return getNotificationDriver().openSystemSettingsAsync();
}

/**
 * Derives the clear user-facing permission & reminder status label required by Settings:
 * - 'Permission unavailable'
 * - 'Permission denied'
 * - 'Disabled' (when app-level toggle is off, or permission is undetermined)
 * - 'Enabled' (when both app-level toggle is on AND OS permission is granted/provisional)
 *
 * Never misrepresents app-level reminder preferences as OS permission status.
 */
export function deriveNotificationDisplayStatus(
  settings: Pick<NotificationSettings, 'remindersEnabled'>,
  permission: NotificationPermissionResult
): NotificationPermissionDisplayStatus {
  if (permission.status === 'unavailable') {
    return 'Permission unavailable';
  }
  if (permission.status === 'denied') {
    return 'Permission denied';
  }
  if (!settings.remindersEnabled || !permission.granted) {
    return 'Disabled';
  }
  return 'Enabled';
}
