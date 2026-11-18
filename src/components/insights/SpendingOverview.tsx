import {
  AlertCircle,
  CalendarRange,
  Calculator,
  Layers,
  TrendingUp,
} from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../../constants';
import { SpendingInsightsOverview } from '../../services/insights';
import { AppCard } from '../AppCard';
import { AppText } from '../AppText';

export interface SpendingOverviewProps {
  overview: SpendingInsightsOverview;
}

export function SpendingOverview({
  overview,
}: SpendingOverviewProps): React.JSX.Element {
  return (
    <View style={styles.container}>
      {/* Primary Monthly Hero Banner */}
      <AppCard variant="outlined" style={styles.heroCard}>
        <View style={styles.heroHeaderRow}>
          <View style={styles.heroIconWrap}>
            <TrendingUp size={20} color={COLORS.primary} />
          </View>
          <View style={styles.heroBadge}>
            <AppText variant="caption" weight="semibold" color={COLORS.primary}>
              {overview.activeInrSubscriptionCount}{' '}
              {overview.activeInrSubscriptionCount === 1
                ? 'active plan'
                : 'active plans'}
            </AppText>
          </View>
        </View>

        <AppText variant="bodySmall" color={COLORS.textSecondary}>
          Monthly equivalent spending
        </AppText>
        <AppText
          variant="display"
          weight="bold"
          color={COLORS.textPrimary}
          style={styles.heroAmount}
        >
          {overview.formattedMonthlyEquivalent}
        </AppText>
        <AppText variant="caption" color={COLORS.textSecondary}>
          Normalized across weekly, monthly, quarterly, and yearly active INR
          subscriptions
        </AppText>
      </AppCard>

      {/* Secondary Metrics Grid (Annual, Active Count, Average per Subscription) */}
      <View style={styles.metricsRow}>
        <AppCard variant="outlined" style={styles.metricCard}>
          <View style={styles.metricIconWrap}>
            <CalendarRange size={16} color={COLORS.primary} />
          </View>
          <AppText variant="caption" color={COLORS.textSecondary}>
            Annual equivalent
          </AppText>
          <AppText
            variant="subtitle"
            weight="bold"
            color={COLORS.textPrimary}
            style={styles.metricValue}
          >
            {overview.formattedAnnualEquivalent}
          </AppText>
          <AppText variant="caption" color={COLORS.textSecondary}>
            12-month run rate
          </AppText>
        </AppCard>

        <AppCard variant="outlined" style={styles.metricCard}>
          <View style={styles.metricIconWrap}>
            <Calculator size={16} color={COLORS.primary} />
          </View>
          <AppText variant="caption" color={COLORS.textSecondary}>
            Avg. / subscription
          </AppText>
          <AppText
            variant="subtitle"
            weight="bold"
            color={COLORS.textPrimary}
            style={styles.metricValue}
          >
            {overview.formattedAverageMonthlyEquivalent}
          </AppText>
          <AppText variant="caption" color={COLORS.textSecondary}>
            Per active plan / mo
          </AppText>
        </AppCard>
      </View>

      {/* Active Subscription Count Summary Card */}
      <AppCard variant="surface" style={styles.countSummaryCard}>
        <View style={styles.countSummaryLeft}>
          <View style={styles.countIconWrap}>
            <Layers size={16} color={COLORS.primary} />
          </View>
          <View style={styles.countTextCol}>
            <AppText variant="bodySmall" weight="semibold">
              Active subscriptions analyzed
            </AppText>
            <AppText variant="caption" color={COLORS.textSecondary}>
              {overview.pausedSubscriptionCount > 0 ||
              overview.archivedSubscriptionCount > 0
                ? `${overview.pausedSubscriptionCount} paused • ${overview.archivedSubscriptionCount} archived excluded`
                : 'Paused and archived subscriptions are excluded'}
            </AppText>
          </View>
        </View>
        <View style={styles.countPill}>
          <AppText variant="subtitle" weight="bold" color={COLORS.primary}>
            {overview.activeSubscriptionCount}
          </AppText>
        </View>
      </AppCard>

      {/* Non-INR Exclusion Notice */}
      {overview.currencyExclusionNote ? (
        <View style={styles.exclusionNotice} accessibilityRole="alert">
          <AlertCircle size={16} color={COLORS.warning} />
          <AppText
            variant="caption"
            color={COLORS.textPrimary}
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
    padding: SPACING.lg,
    backgroundColor: COLORS.white,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  heroIconWrap: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightPurple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadge: {
    backgroundColor: COLORS.lightPurple,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xxs,
    borderRadius: RADIUS.full,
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
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.lightPurple,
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
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  countSummaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: SPACING.sm,
  },
  countIconWrap: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.lightPurple,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  countTextCol: {
    flex: 1,
  },
  countPill: {
    minWidth: 36,
    height: 32,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightPurple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exclusionNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warningLight,
    borderWidth: 1,
    borderColor: COLORS.warning,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  exclusionText: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
});
