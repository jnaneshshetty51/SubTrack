import {
  AlertCircle,
  Calculator,
  CalendarRange,
  Layers,
  TrendingUp,
} from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { RADIUS, SPACING } from '../../constants/theme';
import { useTheme } from '../../hooks/useTheme';
import { SpendingInsightsOverview } from '../../services/insights';
import { AppCard } from '../AppCard';
import { AppText } from '../AppText';

export interface SpendingOverviewProps {
  overview: SpendingInsightsOverview;
}

export function SpendingOverview({
  overview,
}: SpendingOverviewProps): React.JSX.Element {
  const { colors, shadows } = useTheme();

  return (
    <View style={styles.container}>
      {/* Hero Monthly Run-Rate Card */}
      <View
        style={[
          styles.heroCard,
          shadows.md,
          {
            backgroundColor: colors.heroBackground,
            borderColor: colors.heroBorder,
          },
        ]}
      >
        <View style={styles.heroHeaderRow}>
          <View
            style={[
              styles.heroIconWrap,
              { backgroundColor: colors.heroSurface },
            ]}
          >
            <TrendingUp size={18} color={colors.heroAccent} />
          </View>
          <View
            style={[
              styles.heroBadge,
              {
                backgroundColor: colors.heroSurface,
                borderColor: colors.heroBorder,
              },
            ]}
          >
            <AppText
              variant="caption"
              weight="semibold"
              color={colors.heroTextPrimary}
              numeric
            >
              {overview.activeInrSubscriptionCount}{' '}
              {overview.activeInrSubscriptionCount === 1
                ? 'active plan'
                : 'active plans'}
            </AppText>
          </View>
        </View>

        <AppText
          variant="overline"
          weight="semibold"
          color={colors.heroTextSecondary}
        >
          Monthly equivalent
        </AppText>
        <AppText
          variant="display"
          weight="bold"
          color={colors.heroTextPrimary}
          numeric
          style={styles.heroAmount}
        >
          {overview.formattedMonthlyEquivalent}
        </AppText>
        <AppText variant="caption" color={colors.heroTextSecondary}>
          Normalized across all active INR billing cycles
        </AppText>
      </View>

      {/* Secondary Metrics Row */}
      <View style={styles.metricsRow}>
        <AppCard variant="elevated" style={styles.metricCard}>
          <View
            style={[
              styles.metricIconWrap,
              { backgroundColor: colors.lightPurple },
            ]}
          >
            <CalendarRange size={16} color={colors.primary} />
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            Annual run rate
          </AppText>
          <AppText
            variant="subtitle"
            weight="bold"
            color={colors.textPrimary}
            numeric
            style={styles.metricValue}
          >
            {overview.formattedAnnualEquivalent}
          </AppText>
          <AppText variant="caption" color={colors.textTertiary}>
            12-month projection
          </AppText>
        </AppCard>

        <AppCard variant="elevated" style={styles.metricCard}>
          <View
            style={[
              styles.metricIconWrap,
              { backgroundColor: colors.lightPurple },
            ]}
          >
            <Calculator size={16} color={colors.primary} />
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            Average / plan
          </AppText>
          <AppText
            variant="subtitle"
            weight="bold"
            color={colors.textPrimary}
            numeric
            style={styles.metricValue}
          >
            {overview.formattedAverageMonthlyEquivalent}
          </AppText>
          <AppText variant="caption" color={colors.textTertiary}>
            Per active plan / mo
          </AppText>
        </AppCard>
      </View>

      {/* Active Subscription Count Strip */}
      <AppCard variant="elevated" style={styles.countSummaryCard}>
        <View style={styles.countSummaryLeft}>
          <View
            style={[
              styles.countIconWrap,
              { backgroundColor: colors.lightPurple },
            ]}
          >
            <Layers size={16} color={colors.primary} />
          </View>
          <View style={styles.countTextCol}>
            <AppText
              variant="bodySmall"
              weight="semibold"
              color={colors.textPrimary}
            >
              Active plans analyzed
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {overview.pausedSubscriptionCount > 0 ||
              overview.archivedSubscriptionCount > 0
                ? `${overview.pausedSubscriptionCount} paused · ${overview.archivedSubscriptionCount} archived excluded`
                : 'Paused and archived plans are excluded'}
            </AppText>
          </View>
        </View>
        <View
          style={[styles.countPill, { backgroundColor: colors.lightPurple }]}
        >
          <AppText
            variant="subtitle"
            weight="bold"
            color={colors.primary}
            numeric
          >
            {overview.activeSubscriptionCount}
          </AppText>
        </View>
      </AppCard>

      {/* Non-INR Exclusion Notice */}
      {overview.currencyExclusionNote ? (
        <View
          style={[
            styles.exclusionNotice,
            {
              backgroundColor: colors.warningLight,
              borderColor: colors.warning,
            },
          ]}
          accessibilityRole="alert"
        >
          <AlertCircle size={16} color={colors.warning} />
          <AppText
            variant="caption"
            color={colors.textPrimary}
            style={styles.exclusionText}
          >
            {overview.currencyExclusionNote}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: SPACING.lg,
    gap: SPACING.sm,
  },
  heroCard: {
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  heroIconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  heroAmount: {
    marginVertical: SPACING.xxs,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  metricCard: {
    flex: 1,
    padding: SPACING.md,
  },
  metricIconWrap: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  metricValue: {
    marginVertical: 2,
  },
  countSummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
  },
  countSummaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: SPACING.sm,
  },
  countIconWrap: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  countTextCol: {
    flex: 1,
  },
  countPill: {
    minWidth: 38,
    height: 34,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exclusionNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  exclusionText: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
});
