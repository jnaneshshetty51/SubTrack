import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { COLORS, SPACING } from '../constants';
import { AppText } from './AppText';

export interface SubTrackLogoProps {
  /** 'mark' renders the rounded square brand icon; 'horizontal' renders the icon + SubTrack wordmark */
  variant?: 'mark' | 'horizontal';
  /** Theme for the wordmark text when variant is 'horizontal' */
  theme?: 'light' | 'white';
  /** Height/width of the square icon mark in dp (default 36) */
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Official SubTrack vector brand mark and horizontal lockup
 * derived directly from `SubTrack-Branding/logo-horizontal.svg`.
 */
export function SubTrackLogo({
  variant = 'mark',
  theme = 'light',
  size = 36,
  style,
}: SubTrackLogoProps): React.JSX.Element {
  const iconElement = (
    <Svg width={size} height={size} viewBox="0 0 480 480" fill="none">
      <Rect x="18" y="18" width="444" height="444" rx="104" fill={COLORS.primary} />
      <G transform="translate(-45, -45) scale(0.55)">
        <Path
          d="M 346 492 A 166 166 0 0 1 627 371"
          fill="none"
          stroke={COLORS.white}
          strokeWidth="58"
          strokeLinecap="round"
        />
        <Path
          d="M 608 320 L 681 387 L 584 406"
          fill="none"
          stroke={COLORS.white}
          strokeWidth="54"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M 678 532 A 166 166 0 0 1 397 653"
          fill="none"
          stroke={COLORS.white}
          strokeWidth="58"
          strokeLinecap="round"
        />
        <Path
          d="M 416 704 L 343 637 L 440 618"
          fill="none"
          stroke={COLORS.white}
          strokeWidth="54"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Rect x="468" y="468" width="88" height="88" rx="23" fill={COLORS.white} />
      </G>
    </Svg>
  );

  if (variant === 'mark') {
    return (
      <View
        style={[styles.markContainer, style]}
        accessible
        accessibilityRole="image"
        accessibilityLabel="SubTicker logo"
      >
        {iconElement}
      </View>
    );
  }

  return (
    <View
      style={[styles.horizontalContainer, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="SubTicker"
    >
      {iconElement}
      <View style={styles.wordmarkRow}>
        <AppText
          variant="title"
          weight="bold"
          color={theme === 'white' ? COLORS.white : COLORS.textPrimary}
          style={styles.wordmarkText}
        >
          Sub
        </AppText>
        <AppText
          variant="title"
          weight="bold"
          color={theme === 'white' ? COLORS.white : COLORS.primary}
          style={styles.wordmarkText}
        >
          Ticker
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  markContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  horizontalContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: SPACING.xs,
  },
  wordmarkText: {
    letterSpacing: -0.5,
  },
});
