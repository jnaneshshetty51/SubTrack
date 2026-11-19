import {
  AlertCircle,
  CalendarClock,
  CreditCard,
  TrendingUp,
} from 'lucide-react-native';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import {
  formatInrFromMinorUnits,
  UpcomingRenewalItem,
} from '../services/billing';
import { CurrencyCode, SpendingForecastResult } from '../types';
import { AppText } from './AppText';

export interface SpendingSummaryCardProps {
  monthlyTotal?: number;
  annualProjected?: number;
  monthlyMinor?: number;
  yearlyMinor?: number;
  formattedMonthlyTotal?: string;
  formattedYearlyTotal?: string;
  activeCount: number;
  overdueCount?: number;
  monthlyBudgetMinor?: number | null;
  nextUpcomingRenewal?: UpcomingRenewalItem | null;
  next30DaysForecast?: SpendingForecastResult | null;
  next90DaysForecast?: SpendingForecastResult | null;
  currencyExclusionNote?: string | null;
  currency?: CurrencyCode;
  isPreview?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function SpendingSummaryCard({
  monthlyTotal = 0,
  annualProjected = 0,
  monthlyMinor,
  yearlyMinor,
  formattedMonthlyTotal,
  formattedYearlyTotal,
  activeCount,
  overdueCount = 0,
  monthlyBudgetMinor = null,
  nextUpcomingRenewal = null,
  next30DaysForecast = null,
  next90DaysForecast = null,
  currencyExclusionNote = null,
  style,
}: SpendingSummaryCardProps): React.JSX.Element {
  const { colors, shadows } = useTheme();

  const resolvedMonthlyMinor =
    monthlyMinor !== undefined ? monthlyMinor : Math.round(monthlyTotal * 100);
  const resolvedYearlyMinor =
    yearlyMinor !== undefined ? yearlyMinor : Math.round(annualProjected * 100);

  const monthlyDisplay =
    formattedMonthlyTotal ??
    formatInrFromMinorUnits(resolvedMonthlyMinor, { alwaysShowDecimals: true });
  const yearlyDisplay =
    formattedYearlyTotal ??
    formatInrFromMinorUnits(resolvedYearlyMinor, { alwaysShowDecimals: true });

  const activeLabel =
    activeCount === 1 ? '1 active plan' : `${activeCount} active plans`;

  const hasBudget =
    typeof monthlyBudgetMinor === 'number' && monthlyBudgetMinor > 0;
  const budgetRatio = hasBudget ? resolvedMonthlyMinor / monthlyBudgetMinor : 0;
  const budgetPercent = Math.round(budgetRatio * 100);
  const budgetBarWidth = Math.min(100, Math.max(0, budgetPercent));
  const budgetBarColor =
    budgetRatio > 1
      ? colors.danger
      : budgetRatio >= 0.8
      ? colors.warning
      : colors.success;

  return (
    <View
      style={[
        styles.card,
        shadows.lg,
        {
          backgroundColor: colors.heroBackground,
          borderColor: colors.heroBorder,
        },
        style,
      ]}
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`Monthly spending ${monthlyDisplay}, ${yearlyDisplay} per year, ${activeLabel}`}
    >
      {/* Subtle Decorative Accent Orb (Clean, Restraint-First) */}
      <View
        pointerEvents="none"
        style={[
          styles.accentOrb,
          { backgroundColor: colors.primary, opacity: 0.22 },
        ]}
      />

      {/* Top Row */}
      <View style={styles.headerRow}>
        <View style={styles.labelRow}>
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: colors.heroSurface },
            ]}
          >
            <TrendingUp size={15} color={colors.heroAccent} />
          </View>
          <AppText
            variant="overline"
            weight="semibold"
            color={colors.heroTextSecondary}
          >
            Monthly run rate
          </AppText>
        </View>

        <View
          style={[
            styles.currencyPill,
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
          >
            INR · ₹
          </AppText>
        </View>
      </View>

      {/* Primary Monthly Total */}
      <AppText
        variant="display"
        weight="bold"
        color={colors.heroTextPrimary}
        numeric
        style={styles.monthlyAmount}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {monthlyDisplay}
      </AppText>

      {/* Yearly Equivalent & Active Count Strip */}
      <View
        style={[styles.metricsFooter, { borderTopColor: colors.heroBorder }]}
      >
        <View style={styles.metricColumn}>
          <AppText
            variant="subtitle"
            weight="bold"
            color={colors.heroTextPrimary}
            numeric
          >
            {yearlyDisplay}
          </AppText>
          <AppText variant="caption" color={colors.heroTextSecondary}>
            Estimated yearly
          </AppText>
        </View>

        <View
          style={[styles.verticalDivider, { backgroundColor: colors.heroBorder }]}
        />

        <View style={styles.metricColumnRight}>
          <View style={styles.activeBadgeRow}>
            <CreditCard size={14} color={colors.heroAccent} />
            <AppText
              variant="bodySmall"
              weight="semibold"
              color={colors.heroTextPrimary}
              numeric
              style={styles.activeCountText}
            >
              {activeLabel}
            </AppText>
          </View>
          <AppText variant="caption" color={colors.heroTextSecondary}>
            Recurring
          </AppText>
        </View>
      </View>

      {/* Monthly Budget Progress Bar (when configured in Settings) */}
      {hasBudget && monthlyBudgetMinor ? (
        <View
          style={[
            styles.budgetBox,
            {
              backgroundColor: colors.heroSurface,
              borderColor: colors.heroBorder,
            },
          ]}
        >
          <View style={styles.budgetLabelRow}>
            <AppText variant="caption" color={colors.heroTextSecondary}>
              Monthly budget · {formatInrFromMinorUnits(monthlyBudgetMinor)}
            </AppText>
            <AppText
              variant="caption"
              weight="bold"
              color={
                budgetRatio > 1 ? colors.danger : colors.heroTextPrimary
              }
              numeric
            >
              {budgetRatio > 1
                ? `${budgetPercent}% (Over)`
                : `${budgetPercent}%`}
            </AppText>
          </View>
          <View
            style={[
              styles.budgetTrack,
              { backgroundColor: 'rgba(255, 255, 255, 0.14)' },
            ]}
          >
            <View
              style={[
                styles.budgetFill,
                {
                  width: `${budgetBarWidth}%`,
                  backgroundColor: budgetBarColor,
                },
              ]}
            />
          </View>
        </View>
      ) : null}

      {/* 30-Day & 90-Day Forecast Strip */}
      {next30DaysForecast && next90DaysForecast && activeCount > 0 ? (
        <View style={styles.forecastRow}>
          <View
            style={[
              styles.forecastTile,
              {
                backgroundColor: colors.heroSurface,
                borderColor: colors.heroBorder,
              },
            ]}
          >
            <AppText variant="caption" color={colors.heroTextSecondary}>
              Next 30 days · {next30DaysForecast.occurrenceCount}
            </AppText>
            <AppText
              variant="body"
              weight="bold"
              color={colors.heroTextPrimary}
              numeric
              style={styles.forecastAmount}
            >
              {next30DaysForecast.formattedProjectedTotal}
            </AppText>
          </View>

          <View
            style={[
              styles.forecastTile,
              {
                backgroundColor: colors.heroSurface,
                borderColor: colors.heroBorder,
              },
            ]}
          >
            <AppText variant="caption" color={colors.heroTextSecondary}>
              Next 90 days · {next90DaysForecast.occurrenceCount}
            </AppText>
            <AppText
              variant="body"
              weight="bold"
              color={colors.heroTextPrimary}
              numeric
              style={styles.forecastAmount}
            >
              {next90DaysForecast.formattedProjectedTotal}
            </AppText>
          </View>
        </View>
      ) : null}

      {/* Next Upcoming Renewal Pill */}
      {nextUpcomingRenewal ? (
        <View
          style={[
            styles.nextRenewalBanner,
            {
              backgroundColor: colors.heroSurface,
              borderColor: colors.heroBorder,
            },
          ]}
        >
          <CalendarClock size={15} color={colors.heroAccent} />
          <AppText
            variant="caption"
            weight="medium"
            color={colors.heroTextPrimary}
            numberOfLines={1}
            style={styles.nextRenewalText}
          >
            Next: {nextUpcomingRenewal.subscription.name} ·{' '}
            {nextUpcomingRenewal.renewal.formattedStoredDate} (
            {nextUpcomingRenewal.renewal.statusLabel})
          </AppText>
        </View>
      ) : null}

      {/* Overdue Alert Pill */}
      {overdueCount > 0 ? (
        <View
          style={[
            styles.alertBanner,
            { backgroundColor: colors.dangerLight },
          ]}
          accessibilityRole="alert"
        >
          <AlertCircle size={14} color={colors.danger} />
          <AppText
            variant="caption"
            weight="semibold"
            color={colors.danger}
            style={styles.alertText}
          >
            {overdueCount === 1
              ? '1 active subscription has a past-due renewal date.'
              : `${overdueCount} active subscriptions have past-due renewal dates.`}
          </AppText>
        </View>
      ) : null}

      {/* Non-INR Currency Exclusion Notice */}
      {currencyExclusionNote ? (
        <View
          style={[
            styles.alertBanner,
            { backgroundColor: colors.warningLight },
          ]}
          accessibilityRole="alert"
        >
          <AlertCircle size={14} color={colors.warning} />
          <AppText
            variant="caption"
            color={colors.textPrimary}
            style={styles.alertText}
          >
            {currencyExclusionNote}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  accentOrb: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: RADIUS.full,
    top: -70,
    right: -50,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.xs,
  },
  currencyPill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  monthlyAmount: {
    marginTop: SPACING.xxs,
    marginBottom: SPACING.md,
  },
  metricsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.md,
    borderTopWidth: 1,
  },
  metricColumn: {
    flex: 1,
    paddingRight: SPACING.xs,
  },
  verticalDivider: {
    width: 1,
    height: 30,
    marginHorizontal: SPACING.sm,
  },
  metricColumnRight: {
    flexShrink: 1,
    alignItems: 'flex-end',
  },
  activeBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  activeCountText: {
    marginLeft: 5,
  },
  budgetBox: {
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 6,
  },
  budgetLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  budgetTrack: {
    height: 6,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  budgetFill: {
    height: '100%',
    borderRadius: RADIUS.full,
  },
  forecastRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
    marginTop: SPACING.md,
  },
  forecastTile: {
    flex: 1,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
  },
  forecastAmount: {
    marginTop: 2,
  },
  nextRenewalBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    marginTop: SPACING.sm,
  },
  nextRenewalText: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    marginTop: SPACING.xs,
  },
  alertText: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
});
