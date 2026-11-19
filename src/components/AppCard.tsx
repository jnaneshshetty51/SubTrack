import React, { useRef } from 'react';
import {
  Animated,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { LAYOUT, RADIUS } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

export type AppCardVariant = 'surface' | 'outlined' | 'tinted' | 'elevated';

export interface AppCardProps {
  children: React.ReactNode;
  variant?: AppCardVariant;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function AppCard({
  children,
  variant = 'elevated',
  onPress,
  style,
  accessibilityLabel,
}: AppCardProps): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const variantStyle: ViewStyle =
    variant === 'elevated'
      ? {
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.borderSubtle,
          ...shadows.sm,
        }
      : variant === 'outlined'
      ? {
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.border,
          ...shadows.sm,
        }
      : variant === 'tinted'
      ? {
          backgroundColor: colors.primarySoft,
          borderWidth: 1,
          borderColor: colors.lightPurple,
        }
      : {
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.borderSubtle,
          ...shadows.sm,
        };

  if (onPress) {
    const handlePressIn = () => {
      Animated.spring(scaleAnim, {
        toValue: 0.985,
        useNativeDriver: true,
        speed: 50,
        bounciness: 0,
      }).start();
    };

    const handlePressOut = () => {
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        speed: 35,
        bounciness: 4,
      }).start();
    };

    return (
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <Pressable
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [
            styles.base,
            variantStyle,
            pressed && styles.pressed,
            style,
          ]}
        >
          {children}
        </Pressable>
      </Animated.View>
    );
  }

  return <View style={[styles.base, variantStyle, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADIUS.lg,
    padding: LAYOUT.cardPadding,
  },
  pressed: {
    opacity: 0.94,
  },
});
