import { PieChart } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LAYOUT, RADIUS, SPACING } from '../../constants/theme';
import { useTheme } from '../../hooks/useTheme';
import { CategorySpendingItem } from '../../services/insights';
import { AppCard } from '../AppCard';
import { AppText } from '../AppText';

export interface CategoryBreakdownProps {
  categories: ReadonlyArray<CategorySpendingItem>;
  totalFormattedMonthly: string;
}

export function CategoryBreakdown({
  categories,
  totalFormattedMonthly,
}: CategoryBreakdownProps): React.JSX.Element {
  const { colors } = useTheme();
  const [showZeroCategories, setShowZeroCategories] = useState<boolean>(false);

  const activeCategories = categories.filter((c) => c.activeCount > 0);
  const zeroCategories = categories.filter((c) => c.activeCount === 0);
  const visibleCategories =
    showZeroCategories || activeCategories.length === 0
      ? categories
      : activeCategories;

  return (
    <AppCard variant="elevated" style={styles.card}>
      <View style={styles.headerRow}>
        <View
          style={[styles.iconCircle, { backgroundColor: colors.lightPurple }]}
        >
          <PieChart size={18} color={colors.primary} />
        </View>
        <View style={styles.headerTextCol}>
          <AppText variant="body" weight="semibold" color={colors.textPrimary}>
            Spending by category
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            Share of {totalFormattedMonthly}/mo across{' '}
            {activeCategories.length}{' '}
            {activeCategories.length === 1 ? 'category' : 'categories'}
          </AppText>
        </View>
      </View>

      <View style={styles.categoryList}>
        {visibleCategories.map((item, index) => {
          const barWidthPercent =
            item.percentage > 0
              ? Math.max(4, Math.min(100, item.percentage))
              : 0;
          const isTopCategory = index === 0 && item.monthlyMinorExact > 0;

          return (
            <View
              key={item.category}
              style={styles.categoryRow}
              accessible
              accessibilityLabel={`${item.label}: ${item.formattedMonthly} per month, ${item.formattedPercentage} of monthly spending, ${item.activeCount} active ${
                item.activeCount === 1 ? 'subscription' : 'subscriptions'
              }`}
            >
              <View style={styles.rowTop}>
                <View style={styles.labelGroup}>
                  <AppText
                    variant="bodySmall"
                    weight={item.activeCount > 0 ? 'semibold' : 'regular'}
                    color={
                      item.activeCount > 0
                        ? colors.textPrimary
                        : colors.textSecondary
                    }
                  >
                    {item.label}
                  </AppText>
                  <View
                    style={[
                      styles.countPill,
                      {
                        backgroundColor:
                          item.activeCount > 0
                            ? colors.lightPurple
                            : colors.surface,
                      },
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight="medium"
                      color={
                        item.activeCount > 0
                          ? colors.primary
                          : colors.textSecondary
                      }
                      numeric
                    >
                      {item.activeCount}
                    </AppText>
                  </View>
                </View>

                <View style={styles.amountGroup}>
                  <AppText
                    variant="bodySmall"
                    weight="semibold"
                    color={
                      item.activeCount > 0
                        ? colors.textPrimary
                        : colors.textSecondary
                    }
                    numeric
                  >
                    {item.formattedMonthly}
                  </AppText>
                  <AppText
                    variant="caption"
                    weight="semibold"
                    color={
                      isTopCategory ? colors.primary : colors.textSecondary
                    }
                    numeric
                    style={styles.percentText}
                  >
                    {item.formattedPercentage}
                  </AppText>
                </View>
              </View>

              <View
                style={[styles.barTrack, { backgroundColor: colors.surface }]}
              >
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${barWidthPercent}%`,
                      backgroundColor: isTopCategory
                        ? colors.primary
                        : colors.heroAccent,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>

      {zeroCategories.length > 0 && activeCategories.length > 0 ? (
        <Pressable
          onPress={() => setShowZeroCategories((prev) => !prev)}
          accessibilityRole="button"
          accessibilityLabel={
            showZeroCategories
              ? 'Hide categories with zero active subscriptions'
              : `Show all 9 categories (${zeroCategories.length} unused)`
          }
          style={[
            styles.toggleButton,
            { borderTopColor: colors.borderSubtle },
          ]}
        >
          <AppText variant="caption" weight="semibold" color={colors.primary}>
            {showZeroCategories
              ? 'Hide unused categories'
              : `Show all 9 categories (${zeroCategories.length} unused)`}
          </AppText>
        </Pressable>
      ) : null}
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
    marginBottom: SPACING.md,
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
  categoryList: {
    gap: SPACING.md,
  },
  categoryRow: {
    gap: 6,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  labelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: SPACING.xs,
    gap: SPACING.xs,
  },
  countPill: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  amountGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  percentText: {
    minWidth: 44,
    textAlign: 'right',
  },
  barTrack: {
    height: 7,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: RADIUS.full,
  },
  toggleButton: {
    minHeight: LAYOUT.minTouchTarget,
    marginTop: SPACING.md,
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
