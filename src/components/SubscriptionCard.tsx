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
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, LAYOUT, RADIUS, SPACING } from '../constants';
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
  const iconProps = { size, color };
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
        bg: COLORS.successLight,
        text: COLORS.success,
        label: 'Active',
        icon: <CheckCircle2 size={12} color={COLORS.success} />,
      }
    : isPaused
    ? {
        bg: COLORS.surface,
        text: COLORS.textSecondary,
        label: 'Paused',
        icon: <PauseCircle size={12} color={COLORS.textSecondary} />,
      }
    : {
        bg: COLORS.surface,
        text: COLORS.textSecondary,
        label: 'Archived',
        icon: <Archive size={12} color={COLORS.textSecondary} />,
      };

  const daysRemainingColors =
    renewal.status === 'overdue'
      ? { bg: COLORS.dangerLight, text: COLORS.danger }
      : renewal.status === 'due_today'
      ? { bg: COLORS.warningLight, text: COLORS.warning }
      : { bg: COLORS.lightPurple, text: COLORS.primary };

  return (
    <AppCard
      variant="outlined"
      onPress={onPress ? () => onPress(subscription) : undefined}
      accessibilityLabel={`${subscription.name}, ${formatCategoryLabel(
        subscription.category
      )}, ${displayAmount} ${displayFrequency}, renews ${
        renewal.formattedDate
      }, status ${statusConfig.label}${
        isActive ? `, ${renewal.statusLabel}` : ''
      }`}
      style={[styles.card, isArchived && styles.cardArchived, style]}
    >
      <View style={styles.topRow}>
        <View
          style={[
            styles.iconContainer,
            isArchived && styles.iconContainerArchived,
          ]}
        >
          {renderSubscriptionCategoryIcon(
            subscription.category,
            isArchived ? COLORS.textSecondary : COLORS.primary,
            20
          )}
        </View>

        <View style={styles.infoColumn}>
          <AppText
            variant="body"
            weight="semibold"
            color={isArchived ? COLORS.textSecondary : COLORS.textPrimary}
            numberOfLines={2}
            style={styles.nameText}
          >
            {subscription.name}
          </AppText>
          <AppText variant="caption" color={COLORS.textSecondary}>
            {formatCategoryLabel(subscription.category)}
          </AppText>
        </View>

        <View style={styles.priceColumn}>
          <AppText
            variant="subtitle"
            weight="bold"
            color={isArchived ? COLORS.textSecondary : COLORS.textPrimary}
          >
            {displayAmount}
          </AppText>
          <AppText variant="caption" color={COLORS.textSecondary}>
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
            <MoreVertical size={18} color={COLORS.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.divider} />

      <View style={styles.bottomRow}>
        <View style={styles.renewalRow}>
          <Calendar size={14} color={COLORS.textSecondary} />
          <AppText
            variant="caption"
            color={COLORS.textSecondary}
            style={styles.renewalText}
          >
            Renews {renewal.formattedDate}
          </AppText>
        </View>

        <View style={styles.badgesRow}>
          {/* Days Remaining Badge (shown for active subscriptions) */}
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

          {/* Status Indicator Badge */}
          <View
            style={[
              styles.badgePill,
              styles.statusPillBorder,
              { backgroundColor: statusConfig.bg },
            ]}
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

          {onPress ? <ChevronRight size={16} color={COLORS.textSecondary} /> : null}
        </View>
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: SPACING.sm,
  },
  cardArchived: {
    opacity: 0.78,
    backgroundColor: COLORS.surface,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightPurple,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  iconContainerArchived: {
    backgroundColor: COLORS.border,
  },
  infoColumn: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  nameText: {
    flexShrink: 1,
    marginBottom: 2,
  },
  priceColumn: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  overflowButton: {
    width: LAYOUT.minTouchTarget,
    height: LAYOUT.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: SPACING.xxs,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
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
    marginLeft: SPACING.xxs,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.xs,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  statusPillBorder: {
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  badgeText: {
    marginLeft: 4,
  },
});
