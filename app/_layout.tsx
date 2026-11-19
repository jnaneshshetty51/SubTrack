import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AlertTriangle } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  AppState,
  AppStateStatus,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  AppErrorBoundary,
  AppText,
  EmptyState,
  ScreenContainer,
  ToastProvider,
} from '../src/components';
import { SPACING, TYPOGRAPHY } from '../src/constants';
import {
  PreviewModeProvider,
  SubscriptionsProvider,
  ThemeProvider,
  useSubscriptions,
  useTheme,
} from '../src/hooks';
import {
  reconcileScheduledNotifications,
  resolveNotificationTapTarget,
} from '../src/services';

function NotificationLifecycleCoordinator(): null {
  const router = useRouter();
  const { initialized } = useSubscriptions();
  const lastHandledNotificationIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!initialized) {
      return;
    }

    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'active') {
          void reconcileScheduledNotifications();
        }
      }
    );

    return () => {
      subscription.remove();
    };
  }, [initialized]);

  useEffect(() => {
    if (!initialized) {
      return;
    }

    let isMounted = true;
    let removeListener: (() => void) | null = null;

    async function handleNotificationResponse(
      response:
        | {
            notification?: {
              request?: {
                identifier?: string;
                content?: { data?: Record<string, unknown> };
              };
            };
          }
        | null
        | undefined
    ) {
      const request = response?.notification?.request;
      if (!request) {
        return;
      }

      const notifId = request.identifier ?? null;
      if (notifId && lastHandledNotificationIdRef.current === notifId) {
        return;
      }
      if (notifId) {
        lastHandledNotificationIdRef.current = notifId;
      }

      const resolution = await resolveNotificationTapTarget(
        request.content?.data
      );
      if (isMounted && resolution.shouldNavigate && resolution.targetRoute) {
        router.push(resolution.targetRoute as `/subscription/${string}`);
      }
    }

    void (async () => {
      try {
        const Notifications = await import('expo-notifications');

        if (
          typeof Notifications.getLastNotificationResponseAsync === 'function'
        ) {
          const initialResponse =
            await Notifications.getLastNotificationResponseAsync();
          if (initialResponse && isMounted) {
            await handleNotificationResponse(initialResponse);
            if (
              typeof Notifications.clearLastNotificationResponseAsync ===
              'function'
            ) {
              await Notifications.clearLastNotificationResponseAsync();
            }
          }
        }

        const sub = Notifications.addNotificationResponseReceivedListener(
          (response) => {
            void handleNotificationResponse(response);
          }
        );
        removeListener = () => sub.remove();
      } catch {
        // Ignore in environments where native notification emitter is unavailable
      }
    })();

    return () => {
      isMounted = false;
      removeListener?.();
    };
  }, [initialized, router]);

  return null;
}

function DatabaseGate({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { loading, initialized, error, refreshSubscriptions } =
    useSubscriptions();

  if (!initialized && loading) {
    return (
      <ScreenContainer scrollable={false}>
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText
            variant="bodySmall"
            color={colors.textSecondary}
            style={styles.loadingText}
          >
            Preparing your subscriptions...
          </AppText>
        </View>
      </ScreenContainer>
    );
  }

  if (!initialized && error) {
    return (
      <ScreenContainer scrollable={false}>
        <View style={styles.centeredState}>
          <EmptyState
            icon={<AlertTriangle size={26} color={colors.danger} />}
            title="Database initialization failed"
            description={error}
            actionLabel="Retry initialization"
            onActionPress={() => {
              void refreshSubscriptions();
            }}
          />
        </View>
      </ScreenContainer>
    );
  }

  return <>{children}</>;
}

function ThemedNavigationShell(): React.JSX.Element {
  const { colors, isDark } = useTheme();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <DatabaseGate>
        <NotificationLifecycleCoordinator />
        <Stack
          screenOptions={{
            headerStyle: {
              backgroundColor: colors.background,
            },
            headerTintColor: colors.textPrimary,
            headerTitleStyle: {
              fontFamily: TYPOGRAPHY.fontFamily,
              fontWeight: TYPOGRAPHY.weights.semibold,
              fontSize: TYPOGRAPHY.sizes.subtitle,
            },
            headerShadowVisible: false,
            contentStyle: {
              backgroundColor: colors.background,
            },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen
            name="(tabs)"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="subscription/add"
            options={{
              title: 'Add subscription',
              presentation: 'modal',
              animation: 'slide_from_bottom',
            }}
          />
          <Stack.Screen
            name="subscription/[id]"
            options={{
              title: 'Subscription details',
            }}
          />
          <Stack.Screen
            name="subscription/edit/[id]"
            options={{
              title: 'Edit subscription',
            }}
          />
        </Stack>
      </DatabaseGate>
    </>
  );
}

export default function RootLayout(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppErrorBoundary>
          <SubscriptionsProvider>
            <PreviewModeProvider>
              <ToastProvider>
                <ThemedNavigationShell />
              </ToastProvider>
            </PreviewModeProvider>
          </SubscriptionsProvider>
        </AppErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: SPACING.sm,
  },
});
