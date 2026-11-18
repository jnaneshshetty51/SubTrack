import { Settings } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, LAYOUT, RADIUS, SPACING } from '../constants';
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
  title = 'My subscriptions',
  onPressSettings,
  style,
}: DashboardHeaderProps): React.JSX.Element {
  const resolvedGreeting = greeting ?? getLocalTimeGreeting();

  return (
    <View style={[styles.container, style]} accessibilityRole="header">
      <View style={styles.leftRow}>
        <SubTrackLogo variant="mark" size={40} style={styles.logoMark} />
        <View style={styles.titleBlock}>
          <AppText
            variant="bodySmall"
            weight="medium"
            color={COLORS.textSecondary}
            style={styles.greeting}
          >
            {resolvedGreeting}
          </AppText>
          <AppText variant="heading" weight="bold" color={COLORS.textPrimary}>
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
          pressed && styles.settingsButtonPressed,
        ]}
      >
        <Settings size={20} color={COLORS.textPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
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
    marginBottom: 2,
  },
  settingsButton: {
    width: LAYOUT.minTouchTarget,
    height: LAYOUT.minTouchTarget,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsButtonPressed: {
    opacity: 0.78,
    backgroundColor: COLORS.lightPurple,
  },
});
