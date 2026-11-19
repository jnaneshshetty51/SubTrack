import { ChevronRight, Trophy } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LAYOUT, RADIUS, SPACING } from '../../constants/theme';
import { useTheme } from '../../hooks/useTheme';
import { TopSubscriptionItem } from '../../services/insights';
import { AppCard } from '../AppCard';
import { AppText } from '../AppText';

export interface TopSubscriptionsProps {
  items: ReadonlyArray<TopSubscriptionItem>;
  onSelectSubscription: (subscriptionId: string) => void;
}

export function TopSubscriptions({
  items,
  onSelectSubscription,
}: TopSubscriptionsProps): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <AppCard variant="elevated" style={styles.card}>
      <View style={styles.headerRow}>
        <View
          style={[styles.iconCircle, { backgroundColor: colors.lightPurple }]}
        >
          <Trophy size={18} color={colors.primary} />
        </View>
        <View style={styles.headerTextCol}>
          <AppText variant="body" weight="semibold" color={colors.textPrimary}>
            Top plans by monthly cost
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            Ranked by normalized monthly equivalent in INR (₹)
          </AppText>
        </View>
      </View>

      <View style={styles.list}>
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <Pressable
              key={item.id}
              onPress={() => onSelectSubscription(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`Rank ${item.rank}: ${item.name}, ${item.categoryLabel}, ${item.formattedMonthlyEquivalent} per month (${item.formattedOriginalBilling}). Tap to view details.`}
              style={({ pressed }) => [
                styles.itemRow,
                !isLast && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.borderSubtle,
                },
                pressed && styles.itemRowPressed,
              ]}
            >
              <View
                style={[
                  styles.rankBadge,
                  {
                    backgroundColor:
                      item.rank === 1 ? colors.primary : colors.lightPurple,
                  },
                ]}
              >
                <AppText
                  variant="caption"
                  weight="bold"
                  color={item.rank === 1 ? colors.white : colors.primary}
                  numeric
                >
                  #{item.rank}
                </AppText>
              </View>

              <View style={styles.infoCol}>
                <AppText
                  variant="body"
                  weight="semibold"
                  numberOfLines={1}
                  color={colors.textPrimary}
                >
                  {item.name}
                </AppText>
                <View style={styles.metaRow}>
                  <View
                    style={[
                      styles.categoryPill,
                      { backgroundColor: colors.primarySoft },
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight="medium"
                      color={colors.primary}
                    >
                      {item.categoryLabel}
                    </AppText>
                  </View>
                  <AppText
                    variant="caption"
                    color={colors.textSecondary}
                    numberOfLines={1}
                    style={styles.originalCycleText}
                  >
                    {item.formattedOriginalBilling}
                  </AppText>
                </View>
              </View>

              <View style={styles.rightCol}>
                <AppText
                  variant="body"
                  weight="bold"
                  color={colors.textPrimary}
                  numeric
                >
                  {item.formattedMonthlyEquivalent}
                </AppText>
                <AppText variant="caption" color={colors.textTertiary}>
                  / month
                </AppText>
              </View>

              <ChevronRight
                size={16}
                color={colors.textTertiary}
                style={styles.chevron}
              />
            </Pressable>
          );
        })}
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  headerTextCol: {
    flex: 1,
  },
  list: {
    marginTop: SPACING.xxs,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: LAYOUT.minTouchTarget + 16,
    paddingVertical: SPACING.sm,
  },
  itemRowPressed: {
    opacity: 0.72,
  },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  infoCol: {
    flex: 1,
    paddingRight: SPACING.xs,
    gap: 3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  categoryPill: {
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  originalCycleText: {
    flexShrink: 1,
  },
  rightCol: {
    alignItems: 'flex-end',
    marginRight: SPACING.xxs,
  },
  chevron: {
    marginLeft: 2,
  },
});
