import { useFocusEffect, useRouter } from 'expo-router';
import {
  AlertTriangle,
  Archive,
  ArrowUpDown,
  Check,
  CreditCard,
  Filter,
  Plus,
  Search,
  X,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  ListRenderItemInfo,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {
  AppButton,
  AppInput,
  AppText,
  EmptyState,
  renderSubscriptionCategoryIcon,
  ScreenContainer,
  SubscriptionCard,
} from '../../src/components';
import {
  CATEGORY_OPTIONS,
  COLORS,
  LAYOUT,
  RADIUS,
  SPACING,
} from '../../src/constants';
import { useSubscriptions } from '../../src/hooks';
import {
  queryAndSortSubscriptions,
  SUBSCRIPTION_SORT_OPTIONS,
  SubscriptionCategoryFilter,
  SubscriptionSortOption,
  SubscriptionStatusFilter,
} from '../../src/services/subscriptionManagement';
import { Subscription } from '../../src/types';
import { formatCategoryLabel } from '../../src/utils';

const STATUS_SEGMENTS: ReadonlyArray<{
  label: string;
  value: SubscriptionStatusFilter;
}> = [
  { label: 'All', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Paused', value: 'paused' },
  { label: 'Archived', value: 'archived' },
] as const;

export default function SubscriptionsScreen(): React.JSX.Element {
  const router = useRouter();
  const { subscriptions, error, refreshSubscriptions } = useSubscriptions();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<SubscriptionStatusFilter>('all');
  const [categoryFilter, setCategoryFilter] =
    useState<SubscriptionCategoryFilter>('all');
  const [sortBy, setSortBy] = useState<SubscriptionSortOption>('renewal_asc');

  const [categorySheetOpen, setCategorySheetOpen] = useState<boolean>(false);
  const [sortSheetOpen, setSortSheetOpen] = useState<boolean>(false);

  const hasFocusedOnceRef = useRef<boolean>(false);

  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnceRef.current) {
        hasFocusedOnceRef.current = true;
        return;
      }
      void refreshSubscriptions();
    }, [refreshSubscriptions])
  );

  const queryResult = useMemo(
    () =>
      queryAndSortSubscriptions(subscriptions, {
        searchQuery,
        status: statusFilter,
        category: categoryFilter,
        sortBy,
      }),
    [subscriptions, searchQuery, statusFilter, categoryFilter, sortBy]
  );

  const selectedSortLabel = useMemo(() => {
    const found = SUBSCRIPTION_SORT_OPTIONS.find((opt) => opt.value === sortBy);
    return found ? found.shortLabel : 'Soonest first';
  }, [sortBy]);

  const selectedCategoryLabel = useMemo(() => {
    if (categoryFilter === 'all') {
      return 'All categories';
    }
    return formatCategoryLabel(categoryFilter);
  }, [categoryFilter]);

  const handleOpenAdd = useCallback(() => {
    router.push('/subscription/add');
  }, [router]);

  const handleOpenDetails = useCallback(
    (subscription: Subscription) => {
      router.push(`/subscription/${subscription.id}`);
    },
    [router]
  );

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  const handleClearAllFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('all');
    setCategoryFilter('all');
  }, []);

  const renderSubscriptionItem = useCallback(
    ({ item }: ListRenderItemInfo<Subscription>) => (
      <SubscriptionCard subscription={item} onPress={handleOpenDetails} />
    ),
    [handleOpenDetails]
  );

  const keyExtractor = useCallback((item: Subscription) => item.id, []);

  const renderEmptyComponent = () => {
    if (error) {
      return (
        <EmptyState
          icon={<AlertTriangle size={28} color={COLORS.danger} />}
          title="Could not load subscriptions"
          description={error}
          actionLabel="Retry"
          onActionPress={() => {
            void refreshSubscriptions();
          }}
        />
      );
    }

    if (queryResult.counts.all === 0) {
      return (
        <EmptyState
          icon={<CreditCard size={28} color={COLORS.primary} />}
          title="No subscriptions yet"
          description="Add your first subscription to start tracking recurring payments."
          actionLabel="Add subscription"
          onActionPress={handleOpenAdd}
        />
      );
    }

    if (
      statusFilter === 'archived' &&
      !searchQuery.trim() &&
      categoryFilter === 'all'
    ) {
      return (
        <EmptyState
          icon={<Archive size={28} color={COLORS.textSecondary} />}
          title="Nothing archived"
          description="Archived subscriptions will appear here."
        />
      );
    }

    return (
      <EmptyState
        icon={<Search size={28} color={COLORS.primary} />}
        title="No matching subscriptions"
        description="Try another search or clear your filters."
        actionLabel="Clear filters"
        onActionPress={handleClearAllFilters}
      />
    );
  };

  return (
    <ScreenContainer scrollable={false} contentContainerStyle={styles.screenContent}>
      <FlatList
        data={error ? [] : queryResult.items}
        keyExtractor={keyExtractor}
        renderItem={renderSubscriptionItem}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={5}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.headerSection}>
            {/* Top Header */}
            <View style={styles.titleRow}>
              <View style={styles.titleColumn}>
                <View style={styles.titleWithCountRow}>
                  <AppText variant="heading" weight="bold">
                    Subscriptions
                  </AppText>
                  <View style={styles.totalCountBadge}>
                    <AppText
                      variant="caption"
                      weight="bold"
                      color={COLORS.primary}
                    >
                      {queryResult.counts.all}
                    </AppText>
                  </View>
                </View>
                <AppText variant="bodySmall" color={COLORS.textSecondary}>
                  Manage all your recurring payments
                </AppText>
              </View>

              <AppButton
                title="Add"
                onPress={handleOpenAdd}
                variant="primary"
                size="md"
                leftIcon={<Plus size={18} color={COLORS.white} />}
                accessibilityLabel="Add subscription"
              />
            </View>

            {/* Search Bar */}
            <AppInput
              placeholder="Search subscriptions..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              leftAdornment={<Search size={18} color={COLORS.textSecondary} />}
              rightAdornment={
                searchQuery.length > 0 ? (
                  <Pressable
                    onPress={handleClearSearch}
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    hitSlop={8}
                    style={styles.clearSearchBtn}
                  >
                    <X size={16} color={COLORS.textSecondary} />
                  </Pressable>
                ) : null
              }
              autoCapitalize="none"
              autoCorrect={false}
              containerStyle={styles.searchContainer}
              accessibilityLabel="Search subscriptions"
            />

            {/* Segmented Status Filters (All, Active, Paused, Archived) */}
            <View style={styles.segmentedRow} accessibilityRole="tablist">
              {STATUS_SEGMENTS.map((segment) => {
                const isSelected = statusFilter === segment.value;
                const count = queryResult.counts[segment.value];

                return (
                  <Pressable
                    key={segment.value}
                    onPress={() => setStatusFilter(segment.value)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${segment.label} subscriptions, ${count} items`}
                    style={[
                      styles.segmentTab,
                      isSelected && styles.segmentTabSelected,
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight={isSelected ? 'semibold' : 'medium'}
                      color={isSelected ? COLORS.primary : COLORS.textSecondary}
                      numberOfLines={1}
                    >
                      {segment.label} ({count})
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            {/* Compact Category Filter & Sort Menu Controls */}
            <View style={styles.controlsRow}>
              <Pressable
                onPress={() => setCategorySheetOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Filter by category, currently ${selectedCategoryLabel}`}
                style={[
                  styles.controlTrigger,
                  categoryFilter !== 'all' && styles.controlTriggerActive,
                ]}
              >
                <Filter
                  size={15}
                  color={
                    categoryFilter !== 'all'
                      ? COLORS.primary
                      : COLORS.textSecondary
                  }
                />
                <AppText
                  variant="caption"
                  weight="semibold"
                  color={
                    categoryFilter !== 'all'
                      ? COLORS.primary
                      : COLORS.textPrimary
                  }
                  numberOfLines={1}
                  style={styles.controlTriggerText}
                >
                  {selectedCategoryLabel}
                </AppText>
              </Pressable>

              <Pressable
                onPress={() => setSortSheetOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Sort subscriptions, currently ${selectedSortLabel}`}
                style={styles.controlTrigger}
              >
                <ArrowUpDown size={15} color={COLORS.primary} />
                <AppText
                  variant="caption"
                  weight="semibold"
                  color={COLORS.textPrimary}
                  numberOfLines={1}
                  style={styles.controlTriggerText}
                >
                  {selectedSortLabel}
                </AppText>
              </Pressable>

              {queryResult.hasActiveFilters ? (
                <Pressable
                  onPress={handleClearAllFilters}
                  accessibilityRole="button"
                  accessibilityLabel="Reset filters"
                  style={styles.resetPill}
                >
                  <X size={14} color={COLORS.primary} />
                  <AppText variant="caption" weight="semibold" color={COLORS.primary}>
                    Reset
                  </AppText>
                </Pressable>
              ) : null}
            </View>

            {/* Mixed Currency Price Sort Notice */}
            {queryResult.hasMixedCurrencies &&
            (sortBy === 'price_desc' || sortBy === 'price_asc') ? (
              <View style={styles.currencyGroupNotice}>
                <AppText variant="caption" color={COLORS.textSecondary}>
                  Sorted by normalized monthly cost, grouped by currency (INR first).
                </AppText>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={renderEmptyComponent}
      />

      {/* Compact Category Filter Bottom Sheet Modal */}
      <Modal
        visible={categorySheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCategorySheetOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCategorySheetOpen(false)}
        >
          <Pressable style={styles.sheetContainer} onPress={() => undefined}>
            <View style={styles.sheetHeaderRow}>
              <AppText variant="subtitle" weight="bold">
                Filter by category
              </AppText>
              <Pressable
                onPress={() => setCategorySheetOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close category filter"
                style={styles.sheetCloseBtn}
              >
                <X size={18} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            <Pressable
              onPress={() => {
                setCategoryFilter('all');
                setCategorySheetOpen(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: categoryFilter === 'all' }}
              style={[
                styles.sheetOptionRow,
                categoryFilter === 'all' && styles.sheetOptionSelected,
              ]}
            >
              <AppText
                variant="body"
                weight={categoryFilter === 'all' ? 'semibold' : 'regular'}
                color={
                  categoryFilter === 'all' ? COLORS.primary : COLORS.textPrimary
                }
              >
                All categories
              </AppText>
              {categoryFilter === 'all' ? (
                <Check size={18} color={COLORS.primary} />
              ) : null}
            </Pressable>

            {CATEGORY_OPTIONS.map((cat) => {
              const selected = categoryFilter === cat.value;
              return (
                <Pressable
                  key={cat.value}
                  onPress={() => {
                    setCategoryFilter(cat.value);
                    setCategorySheetOpen(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={[
                    styles.sheetOptionRow,
                    selected && styles.sheetOptionSelected,
                  ]}
                >
                  <View style={styles.sheetOptionLeft}>
                    {renderSubscriptionCategoryIcon(
                      cat.value,
                      selected ? COLORS.primary : COLORS.textSecondary,
                      18
                    )}
                    <AppText
                      variant="body"
                      weight={selected ? 'semibold' : 'regular'}
                      color={selected ? COLORS.primary : COLORS.textPrimary}
                      style={styles.sheetOptionLabel}
                    >
                      {cat.label}
                    </AppText>
                  </View>
                  {selected ? <Check size={18} color={COLORS.primary} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Compact Sort Options Bottom Sheet Modal */}
      <Modal
        visible={sortSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSortSheetOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSortSheetOpen(false)}
        >
          <Pressable style={styles.sheetContainer} onPress={() => undefined}>
            <View style={styles.sheetHeaderRow}>
              <AppText variant="subtitle" weight="bold">
                Sort subscriptions
              </AppText>
              <Pressable
                onPress={() => setSortSheetOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close sort menu"
                style={styles.sheetCloseBtn}
              >
                <X size={18} color={COLORS.textPrimary} />
              </Pressable>
            </View>

            <AppText
              variant="caption"
              color={COLORS.textSecondary}
              style={styles.sortSubtitleNote}
            >
              Price sorting compares normalized monthly equivalent amounts.
            </AppText>

            {SUBSCRIPTION_SORT_OPTIONS.map((option) => {
              const selected = sortBy === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setSortBy(option.value);
                    setSortSheetOpen(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={[
                    styles.sheetOptionRow,
                    selected && styles.sheetOptionSelected,
                  ]}
                >
                  <AppText
                    variant="body"
                    weight={selected ? 'semibold' : 'regular'}
                    color={selected ? COLORS.primary : COLORS.textPrimary}
                  >
                    {option.label}
                  </AppText>
                  {selected ? <Check size={18} color={COLORS.primary} /> : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    paddingTop: LAYOUT.screenPaddingVertical,
  },
  listContent: {
    paddingBottom: SPACING.xxxl,
  },
  headerSection: {
    marginBottom: SPACING.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  titleColumn: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  titleWithCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  totalCountBadge: {
    minWidth: 28,
    height: 24,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.lightPurple,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  searchContainer: {
    marginBottom: SPACING.sm,
  },
  clearSearchBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: SPACING.sm,
  },
  segmentTab: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  segmentTabSelected: {
    backgroundColor: COLORS.lightPurple,
    borderColor: COLORS.primary,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  controlTrigger: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
  },
  controlTriggerActive: {
    backgroundColor: COLORS.lightPurple,
    borderColor: COLORS.primary,
  },
  controlTriggerText: {
    marginLeft: 6,
    flexShrink: 1,
  },
  resetPill: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightPurple,
  },
  currencyGroupNotice: {
    marginTop: 4,
    marginBottom: SPACING.xs,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(23, 23, 28, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    maxHeight: '80%',
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  sheetCloseBtn: {
    width: LAYOUT.minTouchTarget,
    height: LAYOUT.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sortSubtitleNote: {
    marginBottom: SPACING.sm,
  },
  sheetOptionRow: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.md,
    marginBottom: 4,
  },
  sheetOptionSelected: {
    backgroundColor: COLORS.lightPurple,
  },
  sheetOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sheetOptionLabel: {
    marginLeft: SPACING.sm,
  },
});
