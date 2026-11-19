import React from 'react';
import { StyleSheet, Text, TextProps, TextStyle } from 'react-native';
import { TYPOGRAPHY } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

export type AppTextVariant =
  | 'display'
  | 'heading'
  | 'title'
  | 'subtitle'
  | 'body'
  | 'bodySmall'
  | 'caption'
  | 'overline';

export type AppTextWeight = 'regular' | 'medium' | 'semibold' | 'bold';

export interface AppTextProps extends TextProps {
  variant?: AppTextVariant;
  weight?: AppTextWeight;
  color?: string;
  align?: TextStyle['textAlign'];
  /** Enables tabular lining figures (`tabular-nums`) for crisp currency and counter alignment */
  numeric?: boolean;
  children: React.ReactNode;
}

export function AppText({
  variant = 'body',
  weight,
  color,
  align,
  numeric = false,
  style,
  children,
  ...rest
}: AppTextProps): React.JSX.Element {
  const { colors } = useTheme();
  const resolvedWeight = weight ?? DEFAULT_VARIANT_WEIGHT[variant];
  const resolvedColor = color ?? colors.textPrimary;

  return (
    <Text
      style={[
        styles.base,
        variantStyles[variant],
        weightStyles[resolvedWeight],
        { color: resolvedColor },
        numeric && styles.tabularNums,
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
  title: 'bold',
  subtitle: 'semibold',
  body: 'regular',
  bodySmall: 'regular',
  caption: 'medium',
  overline: 'semibold',
};

const styles = StyleSheet.create({
  base: {
    fontFamily: TYPOGRAPHY.fontFamily,
  },
  tabularNums: {
    fontVariant: ['tabular-nums'],
  },
});

const variantStyles = StyleSheet.create({
  display: {
    fontSize: TYPOGRAPHY.sizes.display,
    lineHeight: TYPOGRAPHY.lineHeights.display,
    letterSpacing: -0.9,
  },
  heading: {
    fontSize: TYPOGRAPHY.sizes.heading,
    lineHeight: TYPOGRAPHY.lineHeights.heading,
    letterSpacing: -0.6,
  },
  title: {
    fontSize: TYPOGRAPHY.sizes.title,
    lineHeight: TYPOGRAPHY.lineHeights.title,
    letterSpacing: -0.35,
  },
  subtitle: {
    fontSize: TYPOGRAPHY.sizes.subtitle,
    lineHeight: TYPOGRAPHY.lineHeights.subtitle,
    letterSpacing: -0.2,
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
  overline: {
    fontSize: TYPOGRAPHY.sizes.overline,
    lineHeight: TYPOGRAPHY.lineHeights.overline,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
});

const weightStyles = StyleSheet.create({
  regular: { fontWeight: TYPOGRAPHY.weights.regular },
  medium: { fontWeight: TYPOGRAPHY.weights.medium },
  semibold: { fontWeight: TYPOGRAPHY.weights.semibold },
  bold: { fontWeight: TYPOGRAPHY.weights.bold },
});
