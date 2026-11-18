import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../constants';
import { AppText } from './AppText';

export interface DashboardSkeletonProps {
  style?: StyleProp<ViewStyle>;
}

export function DashboardSkeleton({ style }: DashboardSkeletonProps): React.JSX.Element {
  return (
    <View
      style={[styles.container, style]}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading subscription dashboard"
    >
      {/* Summary Card Skeleton */}
      <View style={styles.summarySkeleton}>
        <View style={styles.skeletonPillSmall} />
        <View style={styles.skeletonDisplayLine} />
        <View style={styles.skeletonFooterRow}>
          <View style={styles.skeletonStatLine} />
          <View style={styles.skeletonStatLine} />
        </View>
      </View>

      {/* Section Header Skeleton */}
      <View style={styles.sectionHeaderRow}>
        <View style={styles.skeletonSectionTitle} />
        <View style={styles.skeletonActionLink} />
      </View>

      {/* Renewal Card Skeletons */}
      {[1, 2, 3].map((item) => (
        <View key={item} style={styles.cardSkeleton}>
          <View style={styles.cardTopRow}>
            <View style={styles.avatarPlaceholder} />
            <View style={styles.textColumnPlaceholder}>
              <View style={styles.titleLinePlaceholder} />
              <View style={styles.subtitleLinePlaceholder} />
            </View>
            <View style={styles.priceLinePlaceholder} />
          </View>
        </View>
      ))}

      <AppText
        variant="caption"
        color={COLORS.textSecondary}
        align="center"
        style={styles.loadingCaption}
      >
        Loading your subscriptions...
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  summarySkeleton: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    marginBottom: SPACING.xl,
  },
  skeletonPillSmall: {
    width: 120,
    height: 16,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  skeletonDisplayLine: {
    width: 180,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.lightPurple,
    marginBottom: SPACING.lg,
  },
  skeletonFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  skeletonStatLine: {
    width: 110,
    height: 18,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.border,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  skeletonSectionTitle: {
    width: 150,
    height: 20,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.border,
  },
  skeletonActionLink: {
    width: 60,
    height: 16,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.border,
  },
  cardSkeleton: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightPurple,
    marginRight: SPACING.sm,
  },
  textColumnPlaceholder: {
    flex: 1,
    gap: SPACING.xs,
  },
  titleLinePlaceholder: {
    width: '65%',
    height: 16,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.border,
  },
  subtitleLinePlaceholder: {
    width: '45%',
    height: 12,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.border,
  },
  priceLinePlaceholder: {
    width: 72,
    height: 20,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.border,
  },
  loadingCaption: {
    marginTop: SPACING.xs,
  },
});
