import { router, useFocusEffect } from 'expo-router';
import {
  AlertTriangle,
  BarChart3,
  Eye,
  PauseCircle,
} from 'lucide-react-native';
import React, { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  AppButton,
  AppCard,
  AppText,
  CategoryBreakdown,
  DashboardSkeleton,
  EmptyState,
  ForecastCard,
  ScreenContainer,
  SectionHeader,
  SpendingOverview,
  TopSubscriptions,
} from '../../src/components';
import {
  COLORS,
  PREVIEW_SAMPLE_SUBSCRIPTIONS,
  RADIUS,
  SPACING,
} from '../../src/constants';
import { usePreviewMode, useSubscriptions } from '../../src/hooks';
import {
  calculateSpendingInsights,
  getTopSubscriptionDetailRoute,
} from '../../src/services/insights';

export default function InsightsScreen(): React.JSX.Element {
  const {
    subscriptions,
    loading,
    initialized,
    error,
    refreshSubscriptions,
  } = useSubscriptions();
  const { isPreviewMode, setPreviewMode } = usePreviewMode();

  useFocusEffect(
    useCallback(() => {
      void refreshSubscriptions();
    }, [refreshSubscriptions])
  );

  const effectiveSubscriptions = useMemo(() => {
    if (
      subscriptions.length === 0 &&
      isPreviewMode &&
      typeof __DEV__ !== 'undefined' &&
      __DEV__
    ) {
      return PREVIEW_SAMPLE_SUBSCRIPTIONS;
    }
    return subscriptions;
  }, [subscriptions, isPreviewMode]);

  const insights = useMemo(
    () => calculateSpendingInsights(effectiveSubscriptions),
    [effectiveSubscriptions]
  );

  const handleAddSubscription = useCallback(() => {
    router.push('/subscription/add');
  }, []);

  const handleViewSubscriptions = useCallback(() => {
    router.push('/(tabs)/subscriptions');
  }, []);

  const handleSelectTopSubscription = useCallback(
    (subscriptionId: string) => {
      if (isPreviewMode && subscriptions.length === 0) {
        return;
      }
      router.push(getTopSubscriptionDetailRoute(subscriptionId));
    },
    [isPreviewMode, subscriptions.length]
  );

  return (
    <ScreenContainer scrollable>
      {/* Screen Header */}
      <View style={styles.headerBlock}>
        <AppText variant="heading" weight="bold">
          Spending insights
        </AppText>
        <AppText variant="bodySmall" color={COLORS.textSecondary}>
          Understand your recurring expenses
        </AppText>
      </View>

      {/* Preview Mode Banner (Development only when previewing sample items) */}
      {subscriptions.length === 0 &&
      isPreviewMode &&
      typeof __DEV__ !== 'undefined' &&
      __DEV__ ? (
        <View style={styles.previewBanner}>
          <Eye size={16} color={COLORS.primary} />
          <AppText
            variant="caption"
            weight="medium"
            color={COLORS.primary}
            style={styles.previewBannerText}
          >
            Showing labeled preview sample insights. Add a real subscription or
            exit preview mode at any time.
          </AppText>
          <AppButton
            title="Exit"
            onPress={() => setPreviewMode(false)}
            variant="ghost"
            size="sm"
          />
        </View>
      ) : null}

      {/* Initial Loading State */}
      {!initialized && loading ? (
        <DashboardSkeleton />
      ) : error ? (
        /* Database Error State — No misleading zero values */
        <AppCard variant="outlined" style={styles.errorCard}>
          <View style={styles.errorIconCircle}>
            <AlertTriangle size={24} color={COLORS.danger} />
          </View>
          <AppText
            variant="title"
            weight="bold"
            align="center"
            style={styles.errorTitle}
          >
            Unable to load spending insights
          </AppText>
          <AppText
            variant="bodySmall"
            color={COLORS.textSecondary}
            align="center"
            style={styles.errorDescription}
          >
            {error}
          </AppText>
          <AppButton
            title="Retry"
            onPress={() => {
              void refreshSubscriptions();
            }}
            variant="primary"
            size="md"
            accessibilityLabel="Retry loading spending insights"
          />
        </AppCard>
      ) : !insights.hasAnySubscriptions ? (
        /* Empty State 1: No subscriptions at all */
        <EmptyState
          icon={<BarChart3 size={28} color={COLORS.primary} />}
          title="No insights yet"
          description="Add subscriptions to understand your recurring spending."
          actionLabel="Add subscription"
          onActionPress={handleAddSubscription}
        />
      ) : !insights.hasActiveSubscriptions ? (
        /* Empty State 2: Subscriptions exist, but none are active */
        <EmptyState
          icon={<PauseCircle size={28} color={COLORS.primary} />}
          title="No active subscriptions to analyze."
          description={`You have ${insights.overview.pausedSubscriptionCount} paused and ${insights.overview.archivedSubscriptionCount} archived ${
            insights.overview.totalSubscriptionCount === 1
              ? 'subscription'
              : 'subscriptions'
          }. Resume a subscription or add a new active plan to see spending insights.`}
          actionLabel="Add subscription"
          onActionPress={handleAddSubscription}
          secondaryActionLabel="Manage subscriptions"
          onSecondaryActionPress={handleViewSubscriptions}
        />
      ) : (
        /* Populated Insights Content */
        <View style={styles.contentStack}>
          {/* 1. Spending Overview */}
          <SectionHeader
            title="Spending overview"
            subtitle="Normalized recurring cost across active subscriptions"
          />
          <SpendingOverview overview={insights.overview} />

          {/* 2. Category Breakdown */}
          <View style={styles.sectionBlock}>
            <SectionHeader
              title="Category breakdown"
              subtitle="Monthly distribution across subscription categories"
            />
            <CategoryBreakdown
              categories={insights.categoryBreakdown}
              totalFormattedMonthly={
                insights.overview.formattedMonthlyEquivalent
              }
            />
          </View>

          {/* 3. 30-Day and 90-Day Forecast */}
          <View style={styles.sectionBlock}>
            <SectionHeader
              title="30-day and 90-day forecast"
              subtitle="Projected charges scheduled within upcoming windows"
            />
            <ForecastCard
              next30DaysForecast={insights.next30DaysForecast}
              next90DaysForecast={insights.next90DaysForecast}
              disclaimer={insights.forecastDisclaimer}
            />
          </View>

          {/* 4. Top Subscriptions */}
          {insights.topSubscriptions.length > 0 ? (
            <View style={styles.sectionBlock}>
              <SectionHeader
                title="Top subscriptions"
                subtitle="Highest-cost active plans ranked by monthly equivalent"
              />
              <TopSubscriptions
                items={insights.topSubscriptions}
                onSelectSubscription={handleSelectTopSubscription}
              />
            </View>
          ) : null}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    marginBottom: SPACING.lg,
  },
  previewBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lightPurple,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  previewBannerText: {
    flex: 1,
    marginHorizontal: SPACING.xs,
  },
  contentStack: {
    paddingBottom: SPACING.lg,
  },
  sectionBlock: {
    marginBottom: SPACING.lg,
  },
  errorCard: {
    padding: SPACING.xl,
    alignItems: 'center',
    marginTop: SPACING.md,
  },
  errorIconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  errorTitle: {
    marginBottom: SPACING.xs,
  },
  errorDescription: {
    marginBottom: SPACING.lg,
    maxWidth: 300,
  },
});
