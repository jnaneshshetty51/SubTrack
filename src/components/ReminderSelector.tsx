import { Bell } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { REMINDER_OPTIONS } from '../constants/app';
import { LAYOUT, RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { AppText } from './AppText';

export interface ReminderSelectorProps {
  selectedReminderDays: number;
  onSelectReminderDays: (days: number) => void;
  errorText?: string;
}

export function ReminderSelector({
  selectedReminderDays,
  onSelectReminderDays,
  errorText,
}: ReminderSelectorProps): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Bell size={15} color={colors.primary} />
        <AppText variant="bodySmall" weight="semibold" style={styles.labelText}>
          Remind me
        </AppText>
      </View>

      <View style={styles.chipGrid} accessibilityRole="radiogroup">
        {REMINDER_OPTIONS.map((option) => {
          const selected = selectedReminderDays === option.days;
          return (
            <Pressable
              key={option.days}
              onPress={() => onSelectReminderDays(option.days)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`Remind me ${option.label}`}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: selected
                    ? colors.lightPurple
                    : colors.surface,
                  borderColor: selected ? colors.primary : colors.border,
                },
                pressed && styles.chipPressed,
              ]}
            >
              <AppText
                variant="bodySmall"
                weight={selected ? 'semibold' : 'regular'}
                color={selected ? colors.primary : colors.textPrimary}
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {errorText ? (
        <AppText
          variant="caption"
          color={colors.danger}
          style={styles.errorText}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {errorText}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: SPACING.md,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  labelText: {
    marginLeft: SPACING.xs,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    minHeight: LAYOUT.minTouchTarget - 4,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipPressed: {
    opacity: 0.85,
  },
  errorText: {
    marginTop: SPACING.xxs,
  },
});
