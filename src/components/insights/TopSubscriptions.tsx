import { ChevronRight, Trophy } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { COLORS, LAYOUT, RADIUS, SPACING } from '../../constants';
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
  return (
    <AppCard variant="outlined" style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.iconCircle}>
          <Trophy size={18} color={COLORS.primary} />
        </View>
        <View style={styles.headerTextCol}>
          <AppText variant="body" weight="semibold">
            Top subscriptions by monthly cost
          </AppText>
          <AppText variant="caption" color={COLORS.textSecondary}>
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
                !isLast && styles.itemRowBorder,
                pressed && styles.itemRowPressed,
              ]}
            >
              <View
                style={[
                  styles.rankBadge,
                  item.rank === 1 && styles.rankBadgeFirst,
                ]}
              >
                <AppText
                  variant="caption"
                  weight="bold"
                  color={item.rank === 1 ? COLORS.white : COLORS.primary}
                >
                  #{item.rank}
                </AppText>
              </View>

              <View style={styles.infoCol}>
                <AppText
                  variant="body"
                  weight="semibold"
                  numberOfLines={1}
                  color={COLORS.textPrimary}
                >
                  {item.name}
                </AppText>
                <View style={styles.metaRow}>
                  <View style={styles.categoryPill}>
                    <AppText
                      variant="caption"
                      weight="medium"
                      color={COLORS.primary}
                    >
                      {item.categoryLabel}
                    </AppText>
                  </View>
                  <AppText
                    variant="caption"
                    color={COLORS.textSecondary}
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
                  color={COLORS.textPrimary}
                >
                  {item.formattedMonthlyEquivalent}
                </AppText>
                <AppText variant="caption" color={COLORS.textSecondary}>
                  per month
                </AppText>
              </View>

              <ChevronRight
                size={16}
                color={COLORS.textSecondary}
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
    backgroundColor: COLORS.lightPurple,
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
  itemRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  itemRowPressed: {
    opacity: 0.75,
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.lightPurple,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  rankBadgeFirst: {
    backgroundColor: COLORS.primary,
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
    backgroundColor: COLORS.lightPurple,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 1,
    borderRadius: RADIUS.sm,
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
