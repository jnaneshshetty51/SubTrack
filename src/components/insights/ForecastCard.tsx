import { AlertCircle, CalendarClock, Info } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../../constants';
import { FORECAST_DISCLAIMER_NOTE } from '../../services/insights';
import { SpendingForecastResult } from '../../types';
import { AppCard } from '../AppCard';
import { AppText } from '../AppText';

export interface ForecastCardProps {
  next30DaysForecast: SpendingForecastResult;
  next90DaysForecast: SpendingForecastResult;
  disclaimer?: string;
}

export function ForecastCard({
  next30DaysForecast,
  next90DaysForecast,
  disclaimer = FORECAST_DISCLAIMER_NOTE,
}: ForecastCardProps): React.JSX.Element {
  return (
    <View style={styles.container}>
      <View style={styles.cardsRow}>
        {/* 30-Day Forecast */}
        <AppCard variant="outlined" style={styles.forecastCard}>
          <View style={styles.cardHeader}>
            <View style={styles.iconBox}>
              <CalendarClock size={16} color={COLORS.primary} />
            </View>
            <View style={styles.windowBadge}>
              <AppText variant="caption" weight="semibold" color={COLORS.primary}>
                30 days
              </AppText>
            </View>
          </View>

          <AppText variant="caption" color={COLORS.textSecondary}>
            Next 30 days
          </AppText>
          <AppText
            variant="subtitle"
            weight="bold"
            color={COLORS.textPrimary}
            style={styles.amountText}
          >
            {next30DaysForecast.formattedProjectedTotal}
          </AppText>
          <AppText variant="caption" color={COLORS.textSecondary}>
            {next30DaysForecast.occurrenceCount}{' '}
            {next30DaysForecast.occurrenceCount === 1
              ? 'scheduled charge'
              : 'scheduled charges'}
          </AppText>
        </AppCard>

        {/* 90-Day Forecast */}
        <AppCard variant="outlined" style={styles.forecastCard}>
          <View style={styles.cardHeader}>
            <View style={styles.iconBox}>
              <CalendarClock size={16} color={COLORS.primary} />
            </View>
            <View style={styles.windowBadge}>
              <AppText variant="caption" weight="semibold" color={COLORS.primary}>
                90 days
              </AppText>
            </View>
          </View>

          <AppText variant="caption" color={COLORS.textSecondary}>
            Next 90 days
          </AppText>
          <AppText
            variant="subtitle"
            weight="bold"
            color={COLORS.textPrimary}
            style={styles.amountText}
          >
            {next90DaysForecast.formattedProjectedTotal}
          </AppText>
          <AppText variant="caption" color={COLORS.textSecondary}>
            {next90DaysForecast.occurrenceCount}{' '}
            {next90DaysForecast.occurrenceCount === 1
              ? 'scheduled charge'
              : 'scheduled charges'}
          </AppText>
        </AppCard>
      </View>

      {/* Overdue Notice if any active INR subscription has an unresolved past renewal date */}
      {next30DaysForecast.unresolvedOverdueCount > 0 ? (
        <View style={styles.overdueBanner}>
          <AlertCircle size={16} color={COLORS.warning} />
          <AppText
            variant="caption"
            color={COLORS.textPrimary}
            style={styles.bannerText}
          >
            {next30DaysForecast.unresolvedOverdueCount} overdue{' '}
            {next30DaysForecast.unresolvedOverdueCount === 1
              ? 'renewal'
              : 'renewals'}{' '}
            ({next30DaysForecast.formattedUnresolvedOverdue}) precede today and
            are excluded from completed charges until updated.
          </AppText>
        </View>
      ) : null}

      {/* Forecast Disclaimer */}
      <View style={styles.disclaimerRow}>
        <Info size={14} color={COLORS.textSecondary} />
        <AppText
          variant="caption"
          color={COLORS.textSecondary}
          style={styles.disclaimerText}
        >
          {disclaimer}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.sm,
  },
  cardsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  forecastCard: {
    flex: 1,
    padding: SPACING.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.lightPurple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  windowBadge: {
    backgroundColor: COLORS.lightPurple,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  amountText: {
    marginVertical: 2,
  },
  overdueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warningLight,
    borderWidth: 1,
    borderColor: COLORS.warning,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  bannerText: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
  disclaimerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: SPACING.xxs,
    gap: SPACING.xs,
  },
  disclaimerText: {
    flex: 1,
  },
});
