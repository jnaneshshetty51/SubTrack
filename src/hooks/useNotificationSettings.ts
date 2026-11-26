import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import {
  getNotificationSettings,
  NotificationSettings,
  updateNotificationSettings,
} from '../db/notificationJobs';
import {
  checkNotificationPermissionStatus,
  deriveNotificationDisplayStatus,
  NotificationPermissionDisplayStatus,
  openSystemNotificationSettings,
  requestNotificationPermission,
} from '../services/notificationPermissions';
import { NotificationPermissionResult } from '../services/notifications';
import { reconcileScheduledNotifications } from '../services/notificationScheduler';

export interface UseNotificationSettingsValue {
  settings: NotificationSettings;
  permission: NotificationPermissionResult;
  displayStatus: NotificationPermissionDisplayStatus;
  loading: boolean;
  reconciling: boolean;
  warningMessage: string | null;
  setRemindersEnabled: (enabled: boolean) => Promise<void>;
  setDefaultReminderDays: (days: number) => Promise<void>;
  managePermissions: () => Promise<void>;
  refreshNotificationState: () => Promise<void>;
}

const FALLBACK_SETTINGS: NotificationSettings = {
  remindersEnabled: true,
  defaultReminderDays: 3,
  notificationHour: 9,
  notificationMinute: 0,
  permissionPrompted: false,
  updatedAt: '2026-11-18T00:00:00.000Z',
};

const FALLBACK_PERMISSION: NotificationPermissionResult = {
  status: 'undetermined',
  granted: false,
  canAskAgain: true,
};

export function useNotificationSettings(): UseNotificationSettingsValue {
  const [settings, setSettings] =
    useState<NotificationSettings>(FALLBACK_SETTINGS);
  const [permission, setPermission] =
    useState<NotificationPermissionResult>(FALLBACK_PERMISSION);
  const [loading, setLoading] = useState<boolean>(true);
  const [reconciling, setReconciling] = useState<boolean>(false);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);

  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshNotificationState = useCallback(async () => {
    try {
      const [dbSettings, osPerm] = await Promise.all([
        getNotificationSettings(),
        checkNotificationPermissionStatus(),
      ]);
      if (isMountedRef.current) {
        setSettings(dbSettings);
        setPermission(osPerm);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setWarningMessage(
          err instanceof Error
            ? err.message
            : 'Unable to read notification settings.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void refreshNotificationState();
  }, [refreshNotificationState]);

  // Re-check permissions and reconcile when app returns to foreground
  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'active') {
          void (async () => {
            await refreshNotificationState();
            await reconcileScheduledNotifications();
          })();
        }
      }
    );

    return () => {
      subscription.remove();
    };
  }, [refreshNotificationState]);

  const setRemindersEnabled = useCallback(async (enabled: boolean) => {
    if (isMountedRef.current) {
      setReconciling(true);
      setWarningMessage(null);
    }

    try {
      let currentPerm = await checkNotificationPermissionStatus();

      if (enabled && !currentPerm.granted) {
        currentPerm = await requestNotificationPermission();
        if (!currentPerm.granted) {
          if (isMountedRef.current) {
            setPermission(currentPerm);
            setWarningMessage(
              currentPerm.status === 'unavailable'
                ? 'Local notifications are unavailable in this environment.'
                : 'Notification permission was not granted. Enable notifications in system settings to receive renewal alerts.'
            );
          }
        }
      }

      const updatedSettings = await updateNotificationSettings({
        remindersEnabled: enabled,
      });

      if (isMountedRef.current) {
        setSettings(updatedSettings);
        setPermission(currentPerm);
      }

      const result = await reconcileScheduledNotifications();
      if (result.errors.length > 0 && isMountedRef.current) {
        setWarningMessage(
          'Some reminders could not be scheduled and will retry automatically.'
        );
      }
    } catch (err) {
      if (isMountedRef.current) {
        setWarningMessage(
          err instanceof Error
            ? err.message
            : 'Could not update reminder settings.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setReconciling(false);
      }
    }
  }, []);

  const setDefaultReminderDays = useCallback(async (days: number) => {
    if (isMountedRef.current) {
      setReconciling(true);
      setWarningMessage(null);
    }

    try {
      const updated = await updateNotificationSettings({
        defaultReminderDays: days,
      });
      if (isMountedRef.current) {
        setSettings(updated);
      }
      await reconcileScheduledNotifications();
    } catch (err) {
      if (isMountedRef.current) {
        setWarningMessage(
          err instanceof Error
            ? err.message
            : 'Could not update default reminder timing.'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setReconciling(false);
      }
    }
  }, []);

  const managePermissions = useCallback(async () => {
    setWarningMessage(null);
    const current = await checkNotificationPermissionStatus();

    if (current.status === 'undetermined' || current.canAskAgain) {
      const requested = await requestNotificationPermission();
      if (isMountedRef.current) {
        setPermission(requested);
      }
      if (requested.granted) {
        await reconcileScheduledNotifications();
        return;
      }
    }

    const opened = await openSystemNotificationSettings();
    if (!opened && isMountedRef.current) {
      setWarningMessage(
        'Open your device Settings > Notifications > SubTicker to manage notification permissions.'
      );
    }
  }, []);

  const displayStatus = useMemo(
    () => deriveNotificationDisplayStatus(settings, permission),
    [settings, permission]
  );

  return {
    settings,
    permission,
    displayStatus,
    loading,
    reconciling,
    warningMessage,
    setRemindersEnabled,
    setDefaultReminderDays,
    managePermissions,
    refreshNotificationState,
  };
}
