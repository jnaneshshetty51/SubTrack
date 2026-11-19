import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppText } from './AppText';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onActionPress?: () => void;
  secondaryActionLabel?: string;
  onSecondaryActionPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onActionPress,
  secondaryActionLabel,
  onSecondaryActionPress,
  style,
}: EmptyStateProps): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <AppCard variant="elevated" style={[styles.container, style]}>
      {icon ? (
        <View
          style={[styles.iconHalo, { backgroundColor: colors.primarySoft }]}
        >
          <View
            style={[styles.iconCircle, { backgroundColor: colors.lightPurple }]}
          >
            {icon}
          </View>
        </View>
      ) : null}

      <AppText
        variant="title"
        weight="bold"
        align="center"
        color={colors.textPrimary}
        style={styles.title}
      >
        {title}
      </AppText>

      <AppText
        variant="bodySmall"
        color={colors.textSecondary}
        align="center"
        style={styles.description}
      >
        {description}
      </AppText>

      {actionLabel && onActionPress ? (
        <View style={styles.actionWrapper}>
          <AppButton
            title={actionLabel}
            onPress={onActionPress}
            variant="primary"
            size="md"
          />
        </View>
      ) : null}

      {secondaryActionLabel && onSecondaryActionPress ? (
        <View style={styles.secondaryActionWrapper}>
          <AppButton
            title={secondaryActionLabel}
            onPress={onSecondaryActionPress}
            variant="secondary"
            size="md"
          />
        </View>
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xxl,
    paddingHorizontal: SPACING.xl,
  },
  iconHalo: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  iconCircle: {
    width: 54,
    height: 54,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginBottom: SPACING.xs,
  },
  description: {
    maxWidth: 300,
    lineHeight: 21,
  },
  actionWrapper: {
    marginTop: SPACING.lg,
  },
  secondaryActionWrapper: {
    marginTop: SPACING.xs,
  },
});
