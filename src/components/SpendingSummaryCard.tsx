import {
  AlertCircle,
  CalendarClock,
  CreditCard,
  TrendingUp,
} from 'lucide-react-native';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../constants';
import { formatInrFromMinorUnits, UpcomingRenewalItem } from '../services/billing';
import { CurrencyCode, SpendingForecastResult } from '../types';
import { AppText } from './AppText';

export interface SpendingSummaryCardProps {
  /** Major monthly total (optional if monthlyMinor or formattedMonthlyTotal is provided) */
  monthlyTotal?: number;
  /** Major annual total (optional if yearlyMinor or formattedYearlyTotal is provided) */
  annualProjected?: number;
  /** Minor unit monthly total (paise) */
  monthlyMinor?: number;
  /** Minor unit yearly total (paise) */
  yearlyMinor?: number;
  /** Pre-formatted monthly total string (e.g. "₹1,247.00") */
  formattedMonthlyTotal?: string;
  /** Pre-formatted yearly total string (e.g. "₹14,964.00") */
  formattedYearlyTotal?: string;
  activeCount: number;
  overdueCount?: number;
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
  nextUpcomingRenewal = null,
  next30DaysForecast = null,
  next90DaysForecast = null,
  currencyExclusionNote = null,
  style,
}: SpendingSummaryCardProps): React.JSX.Element {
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
    activeCount === 1
      ? '1 active subscription'
      : `${activeCount} active subscriptions`;

  return (
    <View
      style={[styles.card, style]}
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`Monthly spending ${monthlyDisplay}, ${yearlyDisplay} per year, ${activeLabel}`}
    >
      {/* Top Row */}
      <View style={styles.headerRow}>
        <View style={styles.labelRow}>
          <View style={styles.iconBadge}>
            <TrendingUp size={16} color={COLORS.primary} />
          </View>
          <AppText variant="bodySmall" weight="medium" color={COLORS.lightPurple}>
            Monthly spending
          </AppText>
        </View>

        <View style={styles.estimatePill}>
          <AppText variant="caption" weight="semibold" color={COLORS.primary}>
            INR (₹)
          </AppText>
        </View>
      </View>

      {/* Primary Monthly Total */}
      <AppText
        variant="display"
        weight="bold"
        color={COLORS.white}
        style={styles.monthlyAmount}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {monthlyDisplay}
      </AppText>

      {/* Yearly Equivalent & Active Count Row */}
      <View style={styles.metricsFooter}>
        <View style={styles.metricColumn}>
          <AppText variant="body" weight="semibold" color={COLORS.white}>
            {yearlyDisplay} / year
          </AppText>
          <AppText variant="caption" color={COLORS.lightPurple}>
            Estimated yearly equivalent
          </AppText>
        </View>

        <View style={styles.verticalDivider} />

        <View style={styles.metricColumnRight}>
          <View style={styles.activeBadgeRow}>
            <CreditCard size={14} color={COLORS.lightPurple} />
            <AppText
              variant="bodySmall"
              weight="semibold"
              color={COLORS.white}
              style={styles.activeCountText}
            >
              {activeLabel}
            </AppText>
          </View>
        </View>
      </View>

      {/* 30-Day & 90-Day Scheduled Forecast Row */}
      {next30DaysForecast && next90DaysForecast && activeCount > 0 ? (
        <View style={styles.forecastRow}>
          <View style={styles.forecastCol}>
            <AppText variant="caption" color={COLORS.lightPurple}>
              Next 30 days ({next30DaysForecast.occurrenceCount}{' '}
              {next30DaysForecast.occurrenceCount === 1 ? 'renewal' : 'renewals'})
            </AppText>
            <AppText variant="bodySmall" weight="bold" color={COLORS.white}>
              {next30DaysForecast.formattedProjectedTotal}
            </AppText>
          </View>
          <View style={styles.verticalDividerSmall} />
          <View style={styles.forecastCol}>
            <AppText variant="caption" color={COLORS.lightPurple}>
              Next 90 days ({next90DaysForecast.occurrenceCount}{' '}
              {next90DaysForecast.occurrenceCount === 1 ? 'renewal' : 'renewals'})
            </AppText>
            <AppText variant="bodySmall" weight="bold" color={COLORS.white}>
              {next90DaysForecast.formattedProjectedTotal}
            </AppText>
          </View>
        </View>
      ) : null}

      {/* Next Upcoming Renewal Pill */}
      {nextUpcomingRenewal ? (
        <View style={styles.nextRenewalBanner}>
          <CalendarClock size={14} color={COLORS.primary} />
          <AppText
            variant="caption"
            weight="medium"
            color={COLORS.textPrimary}
            numberOfLines={1}
            style={styles.nextRenewalText}
          >
            Next: {nextUpcomingRenewal.subscription.name} •{' '}
            {nextUpcomingRenewal.renewal.formattedStoredDate} (
            {nextUpcomingRenewal.renewal.statusLabel})
          </AppText>
        </View>
      ) : null}

      {/* Overdue Notice Pill */}
      {overdueCount > 0 ? (
        <View style={styles.overdueBanner} accessibilityRole="alert">
          <AlertCircle size={14} color={COLORS.danger} />
          <AppText
            variant="caption"
            weight="medium"
            color={COLORS.danger}
            style={styles.exclusionText}
          >
            {overdueCount === 1
              ? '1 active subscription has a past-due renewal date.'
              : `${overdueCount} active subscriptions have past-due renewal dates.`}
          </AppText>
        </View>
      ) : null}

      {/* Non-INR Currency Exclusion Notice */}
      {currencyExclusionNote ? (
        <View style={styles.exclusionBanner} accessibilityRole="alert">
          <AlertCircle size={14} color={COLORS.warning} />
          <AppText variant="caption" color={COLORS.textPrimary} style={styles.exclusionText}>
            {currencyExclusionNote}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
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
    backgroundColor: COLORS.lightPurple,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.xs,
  },
  estimatePill: {
    backgroundColor: COLORS.lightPurple,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  monthlyAmount: {
    marginVertical: SPACING.xs,
  },
  metricsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(234, 231, 255, 0.25)',
  },
  metricColumn: {
    flex: 1,
    paddingRight: SPACING.xs,
  },
  verticalDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(234, 231, 255, 0.25)',
    marginHorizontal: SPACING.xs,
  },
  verticalDividerSmall: {
    width: 1,
    height: 22,
    backgroundColor: 'rgba(234, 231, 255, 0.25)',
    marginHorizontal: SPACING.xs,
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
    marginLeft: SPACING.xxs,
  },
  forecastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(234, 231, 255, 0.2)',
  },
  forecastCol: {
    flex: 1,
  },
  nextRenewalBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lightPurple,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    marginTop: SPACING.md,
  },
  nextRenewalText: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
  overdueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.dangerLight,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    marginTop: SPACING.xs,
  },
  exclusionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warningLight,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    marginTop: SPACING.xs,
  },
  exclusionText: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
});
