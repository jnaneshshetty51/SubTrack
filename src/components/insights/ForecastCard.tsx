import { AlertCircle, CalendarClock, Info } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { RADIUS, SPACING } from '../../constants/theme';
import { useTheme } from '../../hooks/useTheme';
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
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.cardsRow}>
        <AppCard variant="elevated" style={styles.forecastCard}>
          <View style={styles.cardHeader}>
            <View
              style={[styles.iconBox, { backgroundColor: colors.lightPurple }]}
            >
              <CalendarClock size={16} color={colors.primary} />
            </View>
            <View
              style={[
                styles.windowBadge,
                { backgroundColor: colors.primarySoft },
              ]}
            >
              <AppText
                variant="caption"
                weight="semibold"
                color={colors.primary}
              >
                30 days
              </AppText>
            </View>
          </View>

          <AppText variant="caption" color={colors.textSecondary}>
            Next 30 days
          </AppText>
          <AppText
            variant="subtitle"
            weight="bold"
            color={colors.textPrimary}
            numeric
            style={styles.amountText}
          >
            {next30DaysForecast.formattedProjectedTotal}
          </AppText>
          <AppText variant="caption" color={colors.textTertiary}>
            {next30DaysForecast.occurrenceCount}{' '}
            {next30DaysForecast.occurrenceCount === 1
              ? 'scheduled charge'
              : 'scheduled charges'}
          </AppText>
        </AppCard>

        <AppCard variant="elevated" style={styles.forecastCard}>
          <View style={styles.cardHeader}>
            <View
              style={[styles.iconBox, { backgroundColor: colors.lightPurple }]}
            >
              <CalendarClock size={16} color={colors.primary} />
            </View>
            <View
              style={[
                styles.windowBadge,
                { backgroundColor: colors.primarySoft },
              ]}
            >
              <AppText
                variant="caption"
                weight="semibold"
                color={colors.primary}
              >
                90 days
              </AppText>
            </View>
          </View>

          <AppText variant="caption" color={colors.textSecondary}>
            Next 90 days
          </AppText>
          <AppText
            variant="subtitle"
            weight="bold"
            color={colors.textPrimary}
            numeric
            style={styles.amountText}
          >
            {next90DaysForecast.formattedProjectedTotal}
          </AppText>
          <AppText variant="caption" color={colors.textTertiary}>
            {next90DaysForecast.occurrenceCount}{' '}
            {next90DaysForecast.occurrenceCount === 1
              ? 'scheduled charge'
              : 'scheduled charges'}
          </AppText>
        </AppCard>
      </View>

      {next30DaysForecast.unresolvedOverdueCount > 0 ? (
        <View
          style={[
            styles.overdueBanner,
            {
              backgroundColor: colors.warningLight,
              borderColor: colors.warning,
            },
          ]}
        >
          <AlertCircle size={16} color={colors.warning} />
          <AppText
            variant="caption"
            color={colors.textPrimary}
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

      <View style={styles.disclaimerRow}>
        <Info size={14} color={colors.textTertiary} />
        <AppText
          variant="caption"
          color={colors.textSecondary}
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
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  windowBadge: {
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  amountText: {
    marginVertical: 2,
  },
  overdueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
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
