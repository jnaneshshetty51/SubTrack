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
  RefreshControl,
  ScrollView,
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
  LAYOUT,
  RADIUS,
  SPACING,
} from '../../src/constants';
import { useSubscriptions, useTheme } from '../../src/hooks';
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
  const { colors, shadows } = useTheme();
  const { subscriptions, error, refreshSubscriptions } = useSubscriptions();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] =
    useState<SubscriptionStatusFilter>('all');
  const [categoryFilter, setCategoryFilter] =
    useState<SubscriptionCategoryFilter>('all');
  const [sortBy, setSortBy] = useState<SubscriptionSortOption>('renewal_asc');

  const [categorySheetOpen, setCategorySheetOpen] = useState<boolean>(false);
  const [sortSheetOpen, setSortSheetOpen] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);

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

  const handlePullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshSubscriptions();
    } finally {
      setRefreshing(false);
    }
  }, [refreshSubscriptions]);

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

  const selectedCategoryLabel =
    categoryFilter === 'all'
      ? 'All categories'
      : formatCategoryLabel(categoryFilter);

  const selectedSortLabel =
    SUBSCRIPTION_SORT_OPTIONS.find((opt) => opt.value === sortBy)?.shortLabel ??
    'Soonest first';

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
          icon={<AlertTriangle size={26} color={colors.danger} />}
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
          icon={<CreditCard size={26} color={colors.primary} />}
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
          icon={<Archive size={26} color={colors.textSecondary} />}
          title="Nothing archived"
          description="Archived subscriptions will appear here."
        />
      );
    }

    return (
      <EmptyState
        icon={<Search size={26} color={colors.primary} />}
        title="No matching subscriptions"
        description="Try another search or clear your filters."
        actionLabel="Clear filters"
        onActionPress={handleClearAllFilters}
      />
    );
  };

  return (
    <ScreenContainer
      scrollable={false}
      contentContainerStyle={styles.screenContent}
    >
      <FlatList
        data={error ? [] : queryResult.items}
        keyExtractor={keyExtractor}
        renderItem={renderSubscriptionItem}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.headerSection}>
            {/* Top Header */}
            <View style={styles.titleRow}>
              <View style={styles.titleColumn}>
                <View style={styles.titleWithCountRow}>
                  <AppText
                    variant="heading"
                    weight="bold"
                    color={colors.textPrimary}
                  >
                    Subscriptions
                  </AppText>
                  <View
                    style={[
                      styles.totalCountBadge,
                      { backgroundColor: colors.lightPurple },
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight="bold"
                      color={colors.primary}
                      numeric
                    >
                      {queryResult.counts.all}
                    </AppText>
                  </View>
                </View>
                <AppText variant="bodySmall" color={colors.textSecondary}>
                  Manage all your recurring payments
                </AppText>
              </View>

              <AppButton
                title="Add"
                onPress={handleOpenAdd}
                variant="primary"
                size="sm"
                leftIcon={<Plus size={16} color={colors.white} />}
                accessibilityLabel="Add subscription"
              />
            </View>

            {/* Search Bar */}
            <AppInput
              placeholder="Search subscriptions..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              leftAdornment={<Search size={18} color={colors.textTertiary} />}
              rightAdornment={
                searchQuery.length > 0 ? (
                  <Pressable
                    onPress={handleClearSearch}
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    hitSlop={8}
                    style={styles.clearSearchBtn}
                  >
                    <X size={16} color={colors.textSecondary} />
                  </Pressable>
                ) : null
              }
              autoCapitalize="none"
              autoCorrect={false}
              containerStyle={styles.searchContainer}
              accessibilityLabel="Search subscriptions"
            />

            {/* Apple-Style Recessed Segmented Control */}
            <View
              style={[
                styles.segmentedTrack,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderSubtle,
                },
              ]}
              accessibilityRole="tablist"
            >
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
                      isSelected && [
                        styles.segmentTabSelected,
                        shadows.sm,
                        { backgroundColor: colors.card },
                      ],
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight={isSelected ? 'bold' : 'medium'}
                      color={
                        isSelected ? colors.primary : colors.textSecondary
                      }
                      numberOfLines={1}
                      numeric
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
                  shadows.sm,
                  {
                    backgroundColor:
                      categoryFilter !== 'all'
                        ? colors.lightPurple
                        : colors.card,
                    borderColor:
                      categoryFilter !== 'all'
                        ? colors.primary
                        : colors.borderSubtle,
                  },
                ]}
              >
                <Filter
                  size={14}
                  color={
                    categoryFilter !== 'all'
                      ? colors.primary
                      : colors.textSecondary
                  }
                />
                <AppText
                  variant="caption"
                  weight="semibold"
                  color={
                    categoryFilter !== 'all'
                      ? colors.primary
                      : colors.textPrimary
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
                style={[
                  styles.controlTrigger,
                  shadows.sm,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.borderSubtle,
                  },
                ]}
              >
                <ArrowUpDown size={14} color={colors.primary} />
                <AppText
                  variant="caption"
                  weight="semibold"
                  color={colors.textPrimary}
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
                  style={[
                    styles.resetPill,
                    { backgroundColor: colors.lightPurple },
                  ]}
                >
                  <X size={14} color={colors.primary} />
                  <AppText
                    variant="caption"
                    weight="semibold"
                    color={colors.primary}
                  >
                    Reset
                  </AppText>
                </Pressable>
              ) : null}
            </View>

            {queryResult.hasMixedCurrencies &&
            (sortBy === 'price_desc' || sortBy === 'price_asc') ? (
              <View style={styles.currencyGroupNotice}>
                <AppText variant="caption" color={colors.textSecondary}>
                  Sorted by normalized monthly cost, grouped by currency (INR
                  first).
                </AppText>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={renderEmptyComponent}
      />

      {/* Category Filter Bottom Sheet Modal */}
      <Modal
        visible={categorySheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCategorySheetOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setCategorySheetOpen(false)}
        >
          <Pressable
            style={[
              styles.sheetContainer,
              { backgroundColor: colors.surfaceElevated },
            ]}
            onPress={() => undefined}
          >
            <View
              style={[
                styles.sheetHandle,
                { backgroundColor: colors.border },
              ]}
            />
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
                <X size={18} color={colors.textPrimary} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Pressable
                onPress={() => {
                  setCategoryFilter('all');
                  setCategorySheetOpen(false);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: categoryFilter === 'all' }}
                style={[
                  styles.sheetOptionRow,
                  categoryFilter === 'all' && {
                    backgroundColor: colors.lightPurple,
                  },
                ]}
              >
                <AppText
                  variant="body"
                  weight={categoryFilter === 'all' ? 'semibold' : 'regular'}
                  color={
                    categoryFilter === 'all'
                      ? colors.primary
                      : colors.textPrimary
                  }
                >
                  All categories
                </AppText>
                {categoryFilter === 'all' ? (
                  <Check size={18} color={colors.primary} />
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
                      selected && { backgroundColor: colors.lightPurple },
                    ]}
                  >
                    <View style={styles.sheetOptionLeft}>
                      {renderSubscriptionCategoryIcon(
                        cat.value,
                        selected ? colors.primary : colors.textSecondary,
                        18
                      )}
                      <AppText
                        variant="body"
                        weight={selected ? 'semibold' : 'regular'}
                        color={selected ? colors.primary : colors.textPrimary}
                        style={styles.sheetOptionLabel}
                      >
                        {cat.label}
                      </AppText>
                    </View>
                    {selected ? (
                      <Check size={18} color={colors.primary} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Sort Options Bottom Sheet Modal */}
      <Modal
        visible={sortSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSortSheetOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setSortSheetOpen(false)}
        >
          <Pressable
            style={[
              styles.sheetContainer,
              { backgroundColor: colors.surfaceElevated },
            ]}
            onPress={() => undefined}
          >
            <View
              style={[
                styles.sheetHandle,
                { backgroundColor: colors.border },
              ]}
            />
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
                <X size={18} color={colors.textPrimary} />
              </Pressable>
            </View>

            <AppText
              variant="caption"
              color={colors.textSecondary}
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
                    selected && { backgroundColor: colors.lightPurple },
                  ]}
                >
                  <AppText
                    variant="body"
                    weight={selected ? 'semibold' : 'regular'}
                    color={selected ? colors.primary : colors.textPrimary}
                  >
                    {option.label}
                  </AppText>
                  {selected ? (
                    <Check size={18} color={colors.primary} />
                  ) : null}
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
    paddingBottom: SPACING.xxxl + SPACING.md,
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
  segmentedTrack: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: SPACING.sm,
    gap: 2,
  },
  segmentTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  segmentTabSelected: {},
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  controlTrigger: {
    flex: 1,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
  },
  controlTriggerText: {
    marginLeft: 6,
    flexShrink: 1,
  },
  resetPill: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.md,
  },
  currencyGroupNotice: {
    marginTop: 4,
    marginBottom: SPACING.xs,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl,
    maxHeight: '80%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: RADIUS.full,
    alignSelf: 'center',
    marginBottom: SPACING.sm,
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
  sheetOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sheetOptionLabel: {
    marginLeft: SPACING.sm,
  },
});
