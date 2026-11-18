import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../constants';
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
  return (
    <AppCard variant="surface" style={[styles.container, style]}>
      {icon ? <View style={styles.iconCircle}>{icon}</View> : null}

      <AppText variant="subtitle" weight="semibold" align="center" style={styles.title}>
        {title}
      </AppText>

      <AppText
        variant="bodySmall"
        color={COLORS.textSecondary}
        align="center"
        style={styles.description}
      >
        {description}
      </AppText>

      {actionLabel && onActionPress ? (
        <View style={styles.actionWrapper}>
          <AppButton title={actionLabel} onPress={onActionPress} variant="primary" />
        </View>
      ) : null}

      {secondaryActionLabel && onSecondaryActionPress ? (
        <View style={styles.secondaryActionWrapper}>
          <AppButton
            title={secondaryActionLabel}
            onPress={onSecondaryActionPress}
            variant="secondary"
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
    paddingHorizontal: SPACING.lg,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.lightPurple,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    marginBottom: SPACING.xs,
  },
  description: {
    maxWidth: 300,
  },
  actionWrapper: {
    marginTop: SPACING.lg,
  },
  secondaryActionWrapper: {
    marginTop: SPACING.xs,
  },
});
