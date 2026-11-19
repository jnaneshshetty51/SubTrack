import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

export interface DashboardSkeletonProps {
  style?: StyleProp<ViewStyle>;
}

export function DashboardSkeleton({
  style,
}: DashboardSkeletonProps): React.JSX.Element {
  const { colors } = useTheme();
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[styles.container, { opacity: pulse }, style]}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading subscription dashboard"
    >
      {/* Hero Summary Card Skeleton */}
      <View
        style={[
          styles.summarySkeleton,
          { backgroundColor: colors.card, borderColor: colors.borderSubtle },
        ]}
      >
        <View
          style={[styles.skeletonPillSmall, { backgroundColor: colors.surface }]}
        />
        <View
          style={[
            styles.skeletonDisplayLine,
            { backgroundColor: colors.lightPurple },
          ]}
        />
        <View
          style={[
            styles.skeletonFooterRow,
            { borderTopColor: colors.borderSubtle },
          ]}
        >
          <View
            style={[
              styles.skeletonStatLine,
              { backgroundColor: colors.surface },
            ]}
          />
          <View
            style={[
              styles.skeletonStatLine,
              { backgroundColor: colors.surface },
            ]}
          />
        </View>
      </View>

      {/* Section Header Skeleton */}
      <View style={styles.sectionHeaderRow}>
        <View
          style={[
            styles.skeletonSectionTitle,
            { backgroundColor: colors.surface },
          ]}
        />
        <View
          style={[
            styles.skeletonActionLink,
            { backgroundColor: colors.surface },
          ]}
        />
      </View>

      {/* Renewal Card Skeletons */}
      {[1, 2, 3].map((item) => (
        <View
          key={item}
          style={[
            styles.cardSkeleton,
            { backgroundColor: colors.card, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.cardTopRow}>
            <View
              style={[
                styles.avatarPlaceholder,
                { backgroundColor: colors.lightPurple },
              ]}
            />
            <View style={styles.textColumnPlaceholder}>
              <View
                style={[
                  styles.titleLinePlaceholder,
                  { backgroundColor: colors.surface },
                ]}
              />
              <View
                style={[
                  styles.subtitleLinePlaceholder,
                  { backgroundColor: colors.surface },
                ]}
              />
            </View>
            <View
              style={[
                styles.priceLinePlaceholder,
                { backgroundColor: colors.surface },
              ]}
            />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  summarySkeleton: {
    borderWidth: 1,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    marginBottom: SPACING.xl,
  },
  skeletonPillSmall: {
    width: 120,
    height: 16,
    borderRadius: RADIUS.xs,
    marginBottom: SPACING.md,
  },
  skeletonDisplayLine: {
    width: 190,
    height: 38,
    borderRadius: RADIUS.sm,
    marginBottom: SPACING.lg,
  },
  skeletonFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: SPACING.md,
    borderTopWidth: 1,
  },
  skeletonStatLine: {
    width: 112,
    height: 18,
    borderRadius: RADIUS.xs,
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
    borderRadius: RADIUS.xs,
  },
  skeletonActionLink: {
    width: 60,
    height: 16,
    borderRadius: RADIUS.xs,
  },
  cardSkeleton: {
    borderWidth: 1,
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
    marginRight: SPACING.sm,
  },
  textColumnPlaceholder: {
    flex: 1,
    gap: SPACING.xs,
  },
  titleLinePlaceholder: {
    width: '65%',
    height: 16,
    borderRadius: RADIUS.xs,
  },
  subtitleLinePlaceholder: {
    width: '45%',
    height: 12,
    borderRadius: RADIUS.xs,
  },
  priceLinePlaceholder: {
    width: 72,
    height: 20,
    borderRadius: RADIUS.xs,
  },
});
