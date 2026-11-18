import { useFocusEffect, useRouter } from 'expo-router';
import { AlertTriangle, Plus } from 'lucide-react-native';
import React, { useCallback, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  AppButton,
  DashboardHeader,
  DashboardSkeleton,
  EmptyDashboardState,
  EmptyState,
  ScreenContainer,
  SpendingSummaryCard,
  UpcomingRenewalsList,
} from '../../src/components';
import { COLORS, SPACING } from '../../src/constants';
import { useSubscriptions } from '../../src/hooks';
import { Subscription } from '../../src/types';

export default function HomeScreen(): React.JSX.Element {
  const router = useRouter();
  const {
    subscriptions,
    overview,
    loading,
    initialized,
    error,
    refreshSubscriptions,
  } = useSubscriptions();

  const hasFocusedOnceRef = useRef<boolean>(false);

  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnceRef.current) {
        hasFocusedOnceRef.current = true;
        return;
      }
      void refreshSubscriptions();
    }, [refreshSubscriptions])
  );

  const handleOpenSettings = useCallback(() => {
    router.push('/(tabs)/settings');
  }, [router]);

  const handleOpenAddSubscription = useCallback(() => {
    router.push('/subscription/add');
  }, [router]);

  const handleOpenSubscriptionsTab = useCallback(() => {
    router.push('/(tabs)/subscriptions');
  }, [router]);

  const handleOpenSubscriptionDetails = useCallback(
    (subscription: Subscription) => {
      router.push(`/subscription/${subscription.id}`);
    },
    [router]
  );

  const handleRetry = useCallback(() => {
    void refreshSubscriptions();
  }, [refreshSubscriptions]);

  return (
    <ScreenContainer scrollable>
      {/* Header with Local Time Greeting, "My subscriptions", and Settings Button */}
      <DashboardHeader
        title="My subscriptions"
        onPressSettings={handleOpenSettings}
      />

      {/* Loading State */}
      {loading && !initialized ? (
        <DashboardSkeleton />
      ) : error ? (
        /* Error State — Never displays misleading zero totals */
        <View style={styles.errorBlock}>
          <EmptyState
            icon={<AlertTriangle size={28} color={COLORS.danger} />}
            title="Could not load subscriptions"
            description={error}
            actionLabel="Retry"
            onActionPress={handleRetry}
          />
        </View>
      ) : (
        /* Loaded Dashboard Content from SQLite */
        <>
          <SpendingSummaryCard
            monthlyMinor={overview.monthlyEquivalentMinorRounded}
            yearlyMinor={overview.yearlyEquivalentMinorRounded}
            formattedMonthlyTotal={overview.formattedMonthlyTotal}
            formattedYearlyTotal={overview.formattedYearlyTotal}
            activeCount={overview.activeSubscriptionCount}
            overdueCount={overview.overdueRenewalCount}
            nextUpcomingRenewal={overview.nextUpcomingRenewal}
            next30DaysForecast={overview.next30DaysForecast}
            next90DaysForecast={overview.next90DaysForecast}
            currencyExclusionNote={overview.currencyExclusionNote}
            currency={overview.currency}
            style={styles.summaryCard}
          />

          {subscriptions.length === 0 ? (
            <EmptyDashboardState
              onPressAddFirstSubscription={handleOpenAddSubscription}
            />
          ) : (
            <UpcomingRenewalsList
              items={overview.upcomingRenewals}
              onPressViewAll={handleOpenSubscriptionsTab}
              onPressSubscription={handleOpenSubscriptionDetails}
            />
          )}
        </>
      )}

      {/* Prominent "+ Add subscription" Action — Works even when DB is empty */}
      <View style={styles.addActionContainer}>
        <AppButton
          title="+ Add subscription"
          onPress={handleOpenAddSubscription}
          variant="primary"
          size="lg"
          fullWidth
          leftIcon={<Plus size={20} color={COLORS.white} />}
          accessibilityLabel="Add subscription"
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    marginBottom: SPACING.xl,
  },
  errorBlock: {
    marginBottom: SPACING.xl,
  },
  addActionContainer: {
    marginTop: SPACING.xs,
    marginBottom: SPACING.md,
  },
});
