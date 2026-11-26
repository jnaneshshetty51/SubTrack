import { getSubscriptionById } from '../db/subscriptions';
import { Subscription } from '../types';
import { formatIndianIntegerGrouping } from '../utils/currency';
import { parseCalendarDate } from '../utils/date';

export const ANDROID_RENEWAL_CHANNEL_ID = 'subticker-renewal-reminders';
export const NOTIFICATION_SOURCE_TAG = 'subticker-renewal-reminder';
export const DEFAULT_NOTIFICATION_HOUR = 9;
export const DEFAULT_NOTIFICATION_MINUTE = 0;

export type OSPermissionStatus =
  | 'granted'
  | 'provisional'
  | 'denied'
  | 'undetermined'
  | 'unavailable';

export interface NotificationPermissionResult {
  status: OSPermissionStatus;
  granted: boolean;
  canAskAgain: boolean;
}

export interface RenewalNotificationPayloadData {
  source: typeof NOTIFICATION_SOURCE_TAG;
  subscriptionId: string;
  occurrenceDate: string;
  reminderDate: string;
  [key: string]: unknown;
}

export interface ScheduledOSNotificationInput {
  title: string;
  body: string;
  triggerDate: Date;
  data: RenewalNotificationPayloadData;
}

export interface PendingOSNotification {
  identifier: string;
  data?: Record<string, unknown>;
  triggerTimestampMs?: number;
}

export interface NotificationPlatformDriver {
  ensureAndroidChannelAsync: () => Promise<void>;
  getPermissionsAsync: () => Promise<NotificationPermissionResult>;
  requestPermissionsAsync: () => Promise<NotificationPermissionResult>;
  scheduleNotificationAsync: (
    input: ScheduledOSNotificationInput
  ) => Promise<string>;
  cancelScheduledNotificationAsync: (identifier: string) => Promise<void>;
  getAllScheduledNotificationsAsync: () => Promise<PendingOSNotification[]>;
  openSystemSettingsAsync: () => Promise<boolean>;
}

const MONTH_FULL_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * Formats an amount in minor units concisely for notification bodies
 * (e.g. 64900 -> "₹649", 19950 -> "₹199.50").
 */
export function formatNotificationAmount(
  amountMinor: number,
  currency = 'INR'
): string {
  const safeMinor = Number.isFinite(amountMinor)
    ? Math.round(Math.abs(amountMinor))
    : 0;
  const major = Math.floor(safeMinor / 100);
  const minor = safeMinor % 100;

  if (currency.toUpperCase() === 'INR') {
    const groupedMajor = formatIndianIntegerGrouping(String(major));
    const decimals = minor > 0 ? `.${String(minor).padStart(2, '0')}` : '';
    return `₹${groupedMajor}${decimals}`;
  }

  const decimals = minor > 0 ? `.${String(minor).padStart(2, '0')}` : '';
  return `${currency.toUpperCase()} ${major}${decimals}`;
}

/**
 * Formats a `YYYY-MM-DD` date string into `"25 November"` for notification bodies.
 */
export function formatNotificationRenewalDate(dateString: string): string {
  const parsed = parseCalendarDate(dateString);
  if (!parsed) {
    return dateString;
  }
  const monthName = MONTH_FULL_NAMES[parsed.month - 1] ?? '';
  return `${parsed.day} ${monthName}`;
}

/**
 * Builds the title, body, and payload data for a subscription renewal reminder notification.
 */
export function buildRenewalNotificationContent(
  subscription: Pick<
    Subscription,
    'id' | 'name' | 'amount_minor' | 'amountMinor' | 'amount' | 'currency'
  >,
  occurrenceDate: string,
  reminderDate: string,
  daysBeforeRenewal: number
): {
  title: string;
  body: string;
  data: RenewalNotificationPayloadData;
} {
  const amountMinor =
    subscription.amount_minor ??
    subscription.amountMinor ??
    Math.round((subscription.amount ?? 0) * 100);
  const formattedAmount = formatNotificationAmount(
    amountMinor,
    subscription.currency
  );
  const formattedDate = formatNotificationRenewalDate(occurrenceDate);

  let title: string;
  let body: string;

  if (daysBeforeRenewal <= 0) {
    title = `${subscription.name} renews today`;
    body = `Your ${formattedAmount} subscription is due for renewal today.`;
  } else if (daysBeforeRenewal === 1) {
    title = `${subscription.name} renews in 1 day`;
    body = `Your ${formattedAmount} subscription is scheduled to renew on ${formattedDate}.`;
  } else {
    title = `${subscription.name} renews in ${daysBeforeRenewal} days`;
    body = `Your ${formattedAmount} subscription is scheduled to renew on ${formattedDate}.`;
  }

  return {
    title,
    body,
    data: {
      source: NOTIFICATION_SOURCE_TAG,
      subscriptionId: subscription.id,
      occurrenceDate,
      reminderDate,
    },
  };
}

let foregroundHandlerConfigured = false;

/**
 * Default production driver backed by `expo-notifications` and `react-native`.
 */
const defaultExpoNotificationDriver: NotificationPlatformDriver = {
  async ensureAndroidChannelAsync(): Promise<void> {
    try {
      const [{ Platform }, Notifications] = await Promise.all([
        import('react-native'),
        import('expo-notifications'),
      ]);

      if (!foregroundHandlerConfigured) {
        Notifications.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
          }),
        });
        foregroundHandlerConfigured = true;
      }

      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(
          ANDROID_RENEWAL_CHANNEL_ID,
          {
            name: 'Subscription Renewal Reminders',
            importance: Notifications.AndroidImportance.HIGH,
            description: 'Reminders before your recurring subscriptions renew',
            lightColor: '#6757E8',
            enableVibrate: true,
            showBadge: false,
            sound: 'default',
            lockscreenVisibility:
              Notifications.AndroidNotificationVisibility.PRIVATE,
          }
        );
      }
    } catch {
      // Gracefully ignore in non-native environments
    }
  },

  async getPermissionsAsync(): Promise<NotificationPermissionResult> {
    try {
      await this.ensureAndroidChannelAsync();
      const Notifications = await import('expo-notifications');
      const response = await Notifications.getPermissionsAsync();

      const iosStatus = response.ios?.status;
      if (
        iosStatus !== undefined &&
        iosStatus === Notifications.IosAuthorizationStatus.PROVISIONAL
      ) {
        return {
          status: 'provisional',
          granted: true,
          canAskAgain: Boolean(response.canAskAgain),
        };
      }

      if (response.granted || response.status === 'granted') {
        return {
          status: 'granted',
          granted: true,
          canAskAgain: Boolean(response.canAskAgain),
        };
      }

      if (response.status === 'denied') {
        return {
          status: 'denied',
          granted: false,
          canAskAgain: Boolean(response.canAskAgain),
        };
      }

      return {
        status: 'undetermined',
        granted: false,
        canAskAgain: response.canAskAgain ?? true,
      };
    } catch {
      return {
        status: 'unavailable',
        granted: false,
        canAskAgain: false,
      };
    }
  },

  async requestPermissionsAsync(): Promise<NotificationPermissionResult> {
    try {
      await this.ensureAndroidChannelAsync();
      const Notifications = await import('expo-notifications');
      const response = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: false,
          allowSound: true,
        },
      });

      const iosStatus = response.ios?.status;
      if (
        iosStatus !== undefined &&
        iosStatus === Notifications.IosAuthorizationStatus.PROVISIONAL
      ) {
        return {
          status: 'provisional',
          granted: true,
          canAskAgain: Boolean(response.canAskAgain),
        };
      }

      if (response.granted || response.status === 'granted') {
        return {
          status: 'granted',
          granted: true,
          canAskAgain: Boolean(response.canAskAgain),
        };
      }

      return {
        status: 'denied',
        granted: false,
        canAskAgain: Boolean(response.canAskAgain),
      };
    } catch {
      return {
        status: 'unavailable',
        granted: false,
        canAskAgain: false,
      };
    }
  },

  async scheduleNotificationAsync(
    input: ScheduledOSNotificationInput
  ): Promise<string> {
    await this.ensureAndroidChannelAsync();
    const Notifications = await import('expo-notifications');
    return Notifications.scheduleNotificationAsync({
      content: {
        title: input.title,
        body: input.body,
        data: input.data,
        sound: 'default',
        color: '#6757E8',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: input.triggerDate,
        channelId: ANDROID_RENEWAL_CHANNEL_ID,
        delivery: 'bestEffort',
      },
    });
  },

  async cancelScheduledNotificationAsync(identifier: string): Promise<void> {
    const Notifications = await import('expo-notifications');
    await Notifications.cancelScheduledNotificationAsync(identifier);
  },

  async getAllScheduledNotificationsAsync(): Promise<PendingOSNotification[]> {
    try {
      const Notifications = await import('expo-notifications');
      const requests = await Notifications.getAllScheduledNotificationsAsync();
      return requests.map((req) => ({
        identifier: req.identifier,
        data: (req.content.data as Record<string, unknown>) ?? undefined,
      }));
    } catch {
      return [];
    }
  },

  async openSystemSettingsAsync(): Promise<boolean> {
    try {
      const { Linking } = await import('react-native');
      await Linking.openSettings();
      return true;
    } catch {
      return false;
    }
  },
};

let activeNotificationDriver: NotificationPlatformDriver =
  defaultExpoNotificationDriver;

/**
 * Overrides the notification platform driver (used in automated unit & integration tests).
 */
export function setNotificationDriverForTesting(
  driver: NotificationPlatformDriver | null
): void {
  activeNotificationDriver = driver ?? defaultExpoNotificationDriver;
}

export function getNotificationDriver(): NotificationPlatformDriver {
  return activeNotificationDriver;
}

/**
 * Resolves a notification tap payload to a safe Expo Router route.
 * Validates the subscription ID and verifies whether the subscription still exists in SQLite.
 */
export async function resolveNotificationTapTarget(
  data: Record<string, unknown> | null | undefined
): Promise<{
  shouldNavigate: boolean;
  targetRoute: string | null;
  subscriptionId: string | null;
  subscriptionFound: boolean;
}> {
  if (!data || typeof data !== 'object') {
    return {
      shouldNavigate: false,
      targetRoute: null,
      subscriptionId: null,
      subscriptionFound: false,
    };
  }

  const rawId = data.subscriptionId;
  if (typeof rawId !== 'string' || rawId.trim().length === 0) {
    return {
      shouldNavigate: false,
      targetRoute: null,
      subscriptionId: null,
      subscriptionFound: false,
    };
  }

  const subscriptionId = rawId.trim();

  try {
    const existing = await getSubscriptionById(subscriptionId);
    if (existing) {
      return {
        shouldNavigate: true,
        targetRoute: `/subscription/${existing.id}`,
        subscriptionId: existing.id,
        subscriptionFound: true,
      };
    }
  } catch {
    // Fall through to safe fallback route
  }

  return {
    shouldNavigate: true,
    targetRoute: '/(tabs)/subscriptions',
    subscriptionId,
    subscriptionFound: false,
  };
}
