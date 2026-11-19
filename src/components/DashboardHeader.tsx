import { Settings } from 'lucide-react-native';
import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { LAYOUT, RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { getLocalTimeGreeting } from '../utils/dates';
import { AppText } from './AppText';
import { SubTrackLogo } from './SubTrackLogo';

export interface DashboardHeaderProps {
  greeting?: string;
  title?: string;
  onPressSettings: () => void;
  style?: StyleProp<ViewStyle>;
}

export function DashboardHeader({
  greeting,
  title = 'Overview',
  onPressSettings,
  style,
}: DashboardHeaderProps): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const resolvedGreeting = greeting ?? getLocalTimeGreeting();

  return (
    <View style={[styles.container, style]} accessibilityRole="header">
      <View style={styles.leftRow}>
        <SubTrackLogo variant="mark" size={42} style={styles.logoMark} />
        <View style={styles.titleBlock}>
          <AppText
            variant="caption"
            weight="medium"
            color={colors.textSecondary}
            style={styles.greeting}
          >
            {resolvedGreeting}
          </AppText>
          <AppText variant="heading" weight="bold" color={colors.textPrimary}>
            {title}
          </AppText>
        </View>
      </View>

      <Pressable
        onPress={onPressSettings}
        accessibilityRole="button"
        accessibilityLabel="Open Settings"
        accessibilityHint="Navigates to the Settings tab"
        style={({ pressed }) => [
          styles.settingsButton,
          shadows.sm,
          {
            backgroundColor: pressed ? colors.lightPurple : colors.card,
            borderColor: colors.borderSubtle,
          },
        ]}
      >
        <Settings size={20} color={colors.textPrimary} strokeWidth={1.9} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: SPACING.sm,
  },
  logoMark: {
    marginRight: SPACING.sm,
  },
  titleBlock: {
    flex: 1,
  },
  greeting: {
    marginBottom: 1,
  },
  settingsButton: {
    width: LAYOUT.minTouchTarget,
    height: LAYOUT.minTouchTarget,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
