import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { LAYOUT, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { AppText } from './AppText';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  rightElement?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onActionPress,
  rightElement,
  style,
}: SectionHeaderProps): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, style]}>
      <View style={styles.textColumn}>
        <AppText variant="subtitle" weight="bold" color={colors.textPrimary}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText
            variant="caption"
            color={colors.textSecondary}
            style={styles.subtitle}
          >
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {rightElement ? (
        rightElement
      ) : actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          style={({ pressed }) => [
            styles.actionButton,
            pressed && styles.actionPressed,
          ]}
        >
          <AppText variant="bodySmall" weight="semibold" color={colors.primary}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  textColumn: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  subtitle: {
    marginTop: 2,
  },
  actionButton: {
    minHeight: LAYOUT.minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  actionPressed: {
    opacity: 0.7,
  },
});
