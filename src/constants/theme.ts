import { Platform, ViewStyle } from 'react-native';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedThemeMode = 'light' | 'dark';

export interface ThemeColors {
  // Brand
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  lightPurple: string;

  // Surfaces & Canvas
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceSubtle: string;
  card: string;

  // Borders & Dividers
  border: string;
  borderSubtle: string;

  // Typography
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;

  // Hero Card (Revolut/Stripe-inspired deep brand surface)
  heroBackground: string;
  heroSurface: string;
  heroBorder: string;
  heroTextPrimary: string;
  heroTextSecondary: string;
  heroAccent: string;

  // Semantic
  white: string;
  black: string;
  overlay: string;
  success: string;
  successLight: string;
  warning: string;
  warningLight: string;
  danger: string;
  dangerLight: string;
}

export const LIGHT_COLORS: ThemeColors = {
  primary: '#6757E8',
  primaryPressed: '#5445D1',
  primarySoft: '#F1EFFF',
  lightPurple: '#ECE9FF',

  background: '#F6F7FB',
  surface: '#F0F2F7',
  surfaceElevated: '#FFFFFF',
  surfaceSubtle: '#FAFBFD',
  card: '#FFFFFF',

  border: '#E5E7F0',
  borderSubtle: '#EEF0F6',

  textPrimary: '#11131C',
  textSecondary: '#5D6377',
  textTertiary: '#8C93A8',

  heroBackground: '#181633',
  heroSurface: 'rgba(255, 255, 255, 0.08)',
  heroBorder: 'rgba(255, 255, 255, 0.12)',
  heroTextPrimary: '#FFFFFF',
  heroTextSecondary: '#C5C3E8',
  heroAccent: '#8D80FF',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(15, 17, 28, 0.45)',
  success: '#15804D',
  successLight: '#E8F7EF',
  warning: '#B96B0B',
  warningLight: '#FEF4E4',
  danger: '#D12F3B',
  dangerLight: '#FDECEE',
};

export const DARK_COLORS: ThemeColors = {
  primary: '#7D6FF5',
  primaryPressed: '#6A5CE6',
  primarySoft: '#221E42',
  lightPurple: '#26214D',

  background: '#0B0C11',
  surface: '#1A1C26',
  surfaceElevated: '#14161F',
  surfaceSubtle: '#11131B',
  card: '#14161F',

  border: '#252838',
  borderSubtle: '#1D202D',

  textPrimary: '#F3F4F8',
  textSecondary: '#9CA2B8',
  textTertiary: '#6D748B',

  heroBackground: '#1C193D',
  heroSurface: 'rgba(255, 255, 255, 0.07)',
  heroBorder: 'rgba(255, 255, 255, 0.14)',
  heroTextPrimary: '#FFFFFF',
  heroTextSecondary: '#C8C6EC',
  heroAccent: '#9A8EFF',

  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.68)',
  success: '#34D399',
  successLight: '#102D22',
  warning: '#FBBF24',
  warningLight: '#312510',
  danger: '#F87171',
  dangerLight: '#36171C',
};

/**
 * Default light palette export preserved for backwards compatibility.
 * Components should prefer `useTheme().colors` for automatic light/dark reactivity.
 */
export const COLORS = LIGHT_COLORS;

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
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  full: 9999,
} as const;

export const TYPOGRAPHY = {
  fontFamily: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'System',
  }),
  sizes: {
    overline: 11,
    caption: 12,
    bodySmall: 14,
    body: 15,
    subtitle: 17,
    title: 21,
    heading: 26,
    display: 34,
  },
  lineHeights: {
    overline: 14,
    caption: 16,
    bodySmall: 20,
    body: 22,
    subtitle: 24,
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
  screenPaddingHorizontal: 20,
  screenPaddingVertical: 16,
  cardPadding: 16,
} as const;

export interface ThemeShadows {
  sm: ViewStyle;
  md: ViewStyle;
  lg: ViewStyle;
  brand: ViewStyle;
}

export function createThemeShadows(mode: ResolvedThemeMode): ThemeShadows {
  const isDark = mode === 'dark';
  return {
    sm: Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#0C0F1E',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: isDark ? 0.35 : 0.04,
        shadowRadius: 6,
      },
      android: {
        elevation: isDark ? 2 : 1,
      },
      default: {},
    }) ?? {},
    md: Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#0C0F1E',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: isDark ? 0.45 : 0.07,
        shadowRadius: 16,
      },
      android: {
        elevation: isDark ? 4 : 3,
      },
      default: {},
    }) ?? {},
    lg: Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#0C0F1E',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: isDark ? 0.55 : 0.12,
        shadowRadius: 24,
      },
      android: {
        elevation: isDark ? 8 : 6,
      },
      default: {},
    }) ?? {},
    brand: Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#6757E8',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: isDark ? 0.35 : 0.24,
        shadowRadius: 16,
      },
      android: {
        elevation: 4,
      },
      default: {},
    }) ?? {},
  };
}

export const SHADOWS = createThemeShadows('light');
