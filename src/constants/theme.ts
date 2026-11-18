import { Platform } from 'react-native';

export const COLORS = {
  primary: '#6757E8',
  background: '#FFFFFF',
  surface: '#F7F7FA',
  textPrimary: '#17171C',
  textSecondary: '#777782',
  border: '#E9E9EF',
  lightPurple: '#EAE7FF',

  // Semantic accents for status badges and validation (light-mode harmonious)
  white: '#FFFFFF',
  success: '#1D8A56',
  successLight: '#EAF7F0',
  warning: '#C97A16',
  warningLight: '#FDF4E7',
  danger: '#D9383A',
  dangerLight: '#FDECEC',
} as const;

/**
 * 8-point grid spacing system (with 4px and 12px half-step refinements)
 */
export const SPACING = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 48,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;

export const TYPOGRAPHY = {
  fontFamily: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'System',
  }),
  sizes: {
    caption: 12,
    bodySmall: 14,
    body: 16,
    subtitle: 18,
    title: 20,
    heading: 24,
    display: 32,
  },
  lineHeights: {
    caption: 16,
    bodySmall: 20,
    body: 24,
    subtitle: 26,
    title: 28,
    heading: 32,
    display: 40,
  },
  weights: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
  },
} as const;

export const LAYOUT = {
  minTouchTarget: 48,
  screenPaddingHorizontal: 16,
  screenPaddingVertical: 16,
  cardPadding: 16,
} as const;
