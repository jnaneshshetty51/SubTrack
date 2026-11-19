import {
  AlertCircle,
  Archive,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  Dumbbell,
  GraduationCap,
  Layers,
  MoreVertical,
  Music,
  PauseCircle,
  ShoppingBag,
  Tv,
  Zap,
} from 'lucide-react-native';
import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS, LAYOUT, RADIUS, SPACING } from '../constants';
import { useTheme } from '../hooks/useTheme';
import {
  formatBillingFrequency,
  formatSubscriptionOriginalAmount,
} from '../services/billing';
import { Subscription, SubscriptionCategory } from '../types';
import {
  evaluateRenewalDate,
  formatCategoryLabel,
  RenewalDateEvaluation,
} from '../utils';
import { AppCard } from './AppCard';
import { AppText } from './AppText';

export interface SubscriptionCardProps {
  subscription: Subscription;
  renewalEvaluation?: RenewalDateEvaluation;
  formattedAmount?: string;
  formattedFrequency?: string;
  onPress?: (subscription: Subscription) => void;
  onPressOverflow?: (subscription: Subscription) => void;
  style?: StyleProp<ViewStyle>;
}

export function renderSubscriptionCategoryIcon(
  category: SubscriptionCategory,
  color: string = COLORS.primary,
  size = 20
): React.ReactNode {
  const iconProps = { size, color, strokeWidth: 2 };
  switch (category) {
    case 'entertainment':
      return <Tv {...iconProps} />;
    case 'music':
      return <Music {...iconProps} />;
    case 'productivity':
      return <Briefcase {...iconProps} />;
    case 'cloud_storage':
      return <Cloud {...iconProps} />;
    case 'education':
      return <GraduationCap {...iconProps} />;
    case 'fitness':
      return <Dumbbell {...iconProps} />;
    case 'shopping':
      return <ShoppingBag {...iconProps} />;
    case 'utilities':
      return <Zap {...iconProps} />;
    case 'other':
    default:
      return <Layers {...iconProps} />;
  }
}

export function SubscriptionCard({
  subscription,
  renewalEvaluation,
  formattedAmount,
  formattedFrequency,
  onPress,
  onPressOverflow,
  style,
}: SubscriptionCardProps): React.JSX.Element {
  const { colors } = useTheme();

  const amountMinor =
    subscription.amount_minor ??
    subscription.amountMinor ??
    Math.round((subscription.amount ?? 0) * 100);
  const billingInterval =
    subscription.billing_interval ?? subscription.billingInterval ?? 1;
  const billingUnit =
    subscription.billing_unit ?? subscription.billingUnit ?? 'month';
  const renewalDateStr =
    subscription.next_renewal_date ?? subscription.nextRenewalDate;

  const renewal = renewalEvaluation ?? evaluateRenewalDate(renewalDateStr);
  const displayAmount =
    formattedAmount ??
    formatSubscriptionOriginalAmount(amountMinor, subscription.currency);
  const displayFrequency =
    formattedFrequency ?? formatBillingFrequency(billingInterval, billingUnit);

  const isArchived = subscription.status === 'archived';
  const isPaused = subscription.status === 'paused';
  const isActive = subscription.status === 'active';

  const statusConfig = isActive
    ? {
        bg: colors.successLight,
        text: colors.success,
        label: 'Active',
        icon: <CheckCircle2 size={12} color={colors.success} />,
      }
    : isPaused
    ? {
        bg: colors.surface,
        text: colors.textSecondary,
        label: 'Paused',
        icon: <PauseCircle size={12} color={colors.textSecondary} />,
      }
    : {
        bg: colors.surface,
        text: colors.textTertiary,
        label: 'Archived',
        icon: <Archive size={12} color={colors.textTertiary} />,
      };

  const daysRemainingColors =
    renewal.status === 'overdue'
      ? { bg: colors.dangerLight, text: colors.danger }
      : renewal.status === 'due_today'
      ? { bg: colors.warningLight, text: colors.warning }
      : { bg: colors.lightPurple, text: colors.primary };

  return (
    <AppCard
      variant="elevated"
      onPress={onPress ? () => onPress(subscription) : undefined}
      accessibilityLabel={`${subscription.name}, ${formatCategoryLabel(
        subscription.category
      )}, ${displayAmount} ${displayFrequency}, renews ${
        renewal.formattedDate
      }, status ${statusConfig.label}${
        isActive ? `, ${renewal.statusLabel}` : ''
      }`}
      style={[
        styles.card,
        isArchived && { opacity: 0.72, backgroundColor: colors.surfaceSubtle },
        style,
      ]}
    >
      <View style={styles.topRow}>
        <View
          style={[
            styles.iconContainer,
            {
              backgroundColor: isArchived
                ? colors.surface
                : colors.lightPurple,
            },
          ]}
        >
          {renderSubscriptionCategoryIcon(
            subscription.category,
            isArchived ? colors.textTertiary : colors.primary,
            20
          )}
        </View>

        <View style={styles.infoColumn}>
          <AppText
            variant="body"
            weight="semibold"
            color={isArchived ? colors.textSecondary : colors.textPrimary}
            numberOfLines={1}
            style={styles.nameText}
          >
            {subscription.name}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {formatCategoryLabel(subscription.category)}
          </AppText>
        </View>

        <View style={styles.priceColumn}>
          <AppText
            variant="subtitle"
            weight="bold"
            color={isArchived ? colors.textSecondary : colors.textPrimary}
            numeric
          >
            {displayAmount}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {displayFrequency}
          </AppText>
        </View>

        {onPressOverflow ? (
          <Pressable
            onPress={() => onPressOverflow(subscription)}
            accessibilityRole="button"
            accessibilityLabel={`More options for ${subscription.name}`}
            hitSlop={8}
            style={styles.overflowButton}
          >
            <MoreVertical size={18} color={colors.textTertiary} />
          </Pressable>
        ) : null}
      </View>

      <View
        style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
      />

      <View style={styles.bottomRow}>
        <View style={styles.renewalRow}>
          <Calendar size={13} color={colors.textTertiary} />
          <AppText
            variant="caption"
            color={colors.textSecondary}
            style={styles.renewalText}
          >
            {renewal.formattedDate}
          </AppText>
        </View>

        <View style={styles.badgesRow}>
          {isActive ? (
            <View
              style={[
                styles.badgePill,
                { backgroundColor: daysRemainingColors.bg },
              ]}
            >
              {renewal.status === 'overdue' ? (
                <AlertCircle size={12} color={daysRemainingColors.text} />
              ) : (
                <Clock size={12} color={daysRemainingColors.text} />
              )}
              <AppText
                variant="caption"
                weight="semibold"
                color={daysRemainingColors.text}
                style={styles.badgeText}
              >
                {renewal.statusLabel}
              </AppText>
            </View>
          ) : null}

          <View
            style={[styles.badgePill, { backgroundColor: statusConfig.bg }]}
          >
            {statusConfig.icon}
            <AppText
              variant="caption"
              weight="semibold"
              color={statusConfig.text}
              style={styles.badgeText}
            >
              {statusConfig.label}
            </AppText>
          </View>

          {onPress ? (
            <ChevronRight size={15} color={colors.textTertiary} />
          ) : null}
        </View>
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: SPACING.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  infoColumn: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  nameText: {
    marginBottom: 2,
  },
  priceColumn: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  overflowButton: {
    width: LAYOUT.minTouchTarget - 8,
    height: LAYOUT.minTouchTarget - 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  divider: {
    height: 1,
    marginVertical: SPACING.sm,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  renewalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  renewalText: {
    marginLeft: 5,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: {
    marginLeft: 4,
  },
});
