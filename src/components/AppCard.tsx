import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, LAYOUT, RADIUS } from '../constants';

export type AppCardVariant = 'surface' | 'outlined' | 'tinted';

export interface AppCardProps {
  children: React.ReactNode;
  variant?: AppCardVariant;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function AppCard({
  children,
  variant = 'surface',
  onPress,
  style,
  accessibilityLabel,
}: AppCardProps): React.JSX.Element {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [
          styles.base,
          variantStyles[variant],
          pressed && styles.pressed,
          style,
        ]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={[styles.base, variantStyles[variant], style]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADIUS.lg,
    padding: LAYOUT.cardPadding,
  },
  pressed: {
    opacity: 0.9,
  },
});

const variantStyles = StyleSheet.create({
  surface: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  outlined: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tinted: {
    backgroundColor: COLORS.lightPurple,
    borderWidth: 1,
    borderColor: COLORS.lightPurple,
  },
});
