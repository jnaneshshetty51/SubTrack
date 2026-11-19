import { useFocusEffect, useRouter } from 'expo-router';
import { AlertTriangle, Plus } from 'lucide-react-native';
import React, { useCallback, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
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
import { SPACING } from '../../src/constants';
import { useSubscriptions, useTheme } from '../../src/hooks';
import { Subscription } from '../../src/types';

export default function HomeScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors, monthlyBudgetMinor } = useTheme();
  const {
    subscriptions,
    overview,
    loading,
    initialized,
    error,
    refreshSubscriptions,
  } = useSubscriptions();

  const [refreshing, setRefreshing] = useState<boolean>(false);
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

  const handlePullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshSubscriptions();
    } finally {
      setRefreshing(false);
    }
  }, [refreshSubscriptions]);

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
    <ScreenContainer
      scrollable
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handlePullRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <DashboardHeader
        title="My subscriptions"
        onPressSettings={handleOpenSettings}
      />

      {loading && !initialized ? (
        <DashboardSkeleton />
      ) : error ? (
        <View style={styles.errorBlock}>
          <EmptyState
            icon={<AlertTriangle size={26} color={colors.danger} />}
            title="Could not load subscriptions"
            description={error}
            actionLabel="Retry"
            onActionPress={handleRetry}
          />
        </View>
      ) : (
        <>
          <SpendingSummaryCard
            monthlyMinor={overview.monthlyEquivalentMinorRounded}
            yearlyMinor={overview.yearlyEquivalentMinorRounded}
            formattedMonthlyTotal={overview.formattedMonthlyTotal}
            formattedYearlyTotal={overview.formattedYearlyTotal}
            activeCount={overview.activeSubscriptionCount}
            overdueCount={overview.overdueRenewalCount}
            monthlyBudgetMinor={monthlyBudgetMinor}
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

      {subscriptions.length > 0 ? (
        <View style={styles.addActionContainer}>
          <AppButton
            title="Add subscription"
            onPress={handleOpenAddSubscription}
            variant="primary"
            size="lg"
            fullWidth
            leftIcon={<Plus size={20} color={colors.white} />}
            accessibilityLabel="Add subscription"
          />
        </View>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    marginBottom: SPACING.xl,
  },
  errorBlock: {
    marginBottom: SPACING.lg,
  },
  addActionContainer: {
    marginTop: SPACING.xs,
    marginBottom: SPACING.lg,
  },
});
