import React from 'react';
import { StyleSheet, Text, TextProps, TextStyle } from 'react-native';
import { COLORS, TYPOGRAPHY } from '../constants';

export type AppTextVariant =
  | 'display'
  | 'heading'
  | 'title'
  | 'subtitle'
  | 'body'
  | 'bodySmall'
  | 'caption';

export type AppTextWeight = 'regular' | 'medium' | 'semibold' | 'bold';

export interface AppTextProps extends TextProps {
  variant?: AppTextVariant;
  weight?: AppTextWeight;
  color?: string;
  align?: TextStyle['textAlign'];
  children: React.ReactNode;
}

export function AppText({
  variant = 'body',
  weight,
  color = COLORS.textPrimary,
  align,
  style,
  children,
  ...rest
}: AppTextProps): React.JSX.Element {
  const resolvedWeight = weight ?? DEFAULT_VARIANT_WEIGHT[variant];

  return (
    <Text
      style={[
        styles.base,
        variantStyles[variant],
        weightStyles[resolvedWeight],
        { color },
        align ? { textAlign: align } : null,
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}

const DEFAULT_VARIANT_WEIGHT: Record<AppTextVariant, AppTextWeight> = {
  display: 'bold',
  heading: 'bold',
  title: 'semibold',
  subtitle: 'semibold',
  body: 'regular',
  bodySmall: 'regular',
  caption: 'medium',
};

const styles = StyleSheet.create({
  base: {
    fontFamily: TYPOGRAPHY.fontFamily,
    color: COLORS.textPrimary,
  },
});

const variantStyles = StyleSheet.create({
  display: {
    fontSize: TYPOGRAPHY.sizes.display,
    lineHeight: TYPOGRAPHY.lineHeights.display,
    letterSpacing: -0.6,
  },
  heading: {
    fontSize: TYPOGRAPHY.sizes.heading,
    lineHeight: TYPOGRAPHY.lineHeights.heading,
    letterSpacing: -0.4,
  },
  title: {
    fontSize: TYPOGRAPHY.sizes.title,
    lineHeight: TYPOGRAPHY.lineHeights.title,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: TYPOGRAPHY.sizes.subtitle,
    lineHeight: TYPOGRAPHY.lineHeights.subtitle,
  },
  body: {
    fontSize: TYPOGRAPHY.sizes.body,
    lineHeight: TYPOGRAPHY.lineHeights.body,
  },
  bodySmall: {
    fontSize: TYPOGRAPHY.sizes.bodySmall,
    lineHeight: TYPOGRAPHY.lineHeights.bodySmall,
  },
  caption: {
    fontSize: TYPOGRAPHY.sizes.caption,
    lineHeight: TYPOGRAPHY.lineHeights.caption,
  },
});

const weightStyles = StyleSheet.create({
  regular: { fontWeight: TYPOGRAPHY.weights.regular },
  medium: { fontWeight: TYPOGRAPHY.weights.medium },
  semibold: { fontWeight: TYPOGRAPHY.weights.semibold },
  bold: { fontWeight: TYPOGRAPHY.weights.bold },
});
