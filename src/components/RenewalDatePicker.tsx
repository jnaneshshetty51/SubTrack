import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Calendar, ChevronDown } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { COLORS, LAYOUT, RADIUS, SPACING } from '../constants/theme';
import {
  advanceRenewalCalendarDate,
  formatCalendarDateParts,
  formatLocalCalendarDate,
  getTodayCalendarDateString,
  parseCalendarDate,
} from '../utils/dates';
import { AppButton } from './AppButton';
import { AppInput } from './AppInput';
import { AppText } from './AppText';

export interface RenewalDatePickerProps {
  value: string;
  onChangeDate: (dateStr: string) => void;
  mode?: 'create' | 'edit';
  errorText?: string;
}

/**
 * Converts a YYYY-MM-DD calendar date string to a local Date at 12:00:00 noon
 * so native date pickers never experience UTC midnight day-boundary shifts.
 */
function calendarDateStringToLocalNoonDate(dateStr: string): Date {
  const parsed = parseCalendarDate(dateStr);
  if (parsed) {
    return new Date(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0, 0);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
}

/**
 * Extracts local calendar year, month, and day from a native Date object into YYYY-MM-DD.
 */
function localDateToCalendarDateString(date: Date): string {
  return formatCalendarDateParts({
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  });
}

export function RenewalDatePicker({
  value,
  onChangeDate,
  mode = 'create',
  errorText,
}: RenewalDatePickerProps): React.JSX.Element {
  const [showNativePicker, setShowNativePicker] = useState<boolean>(false);
  const [showManualInput, setShowManualInput] = useState<boolean>(false);

  const todayStr = useMemo(() => getTodayCalendarDateString(), []);
  const nextMonthStr = useMemo(
    () => advanceRenewalCalendarDate(todayStr, 1, 'month'),
    [todayStr]
  );
  const nextYearStr = useMemo(
    () => advanceRenewalCalendarDate(todayStr, 1, 'year'),
    [todayStr]
  );

  const pickerDateValue = useMemo(
    () => calendarDateStringToLocalNoonDate(value),
    [value]
  );

  const minimumPickerDate = useMemo(() => {
    if (mode === 'create') {
      return calendarDateStringToLocalNoonDate(todayStr);
    }
    return undefined;
  }, [mode, todayStr]);

  const handleNativePickerChange = (
    event: DateTimePickerEvent,
    selectedDate?: Date
  ) => {
    if (Platform.OS === 'android') {
      setShowNativePicker(false);
    }
    if (event.type === 'dismissed' || !selectedDate) {
      return;
    }
    const formatted = localDateToCalendarDateString(selectedDate);
    onChangeDate(formatted);
  };

  const formattedDisplay = parseCalendarDate(value)
    ? `${formatLocalCalendarDate(value)} (${value})`
    : value || 'Select a date';

  return (
    <View style={styles.container}>
      <AppText variant="bodySmall" weight="semibold" style={styles.label}>
        Next renewal date
      </AppText>

      {/* Primary Native Date Trigger Button */}
      <Pressable
        onPress={() => setShowNativePicker((prev) => !prev)}
        accessibilityRole="button"
        accessibilityLabel={`Next renewal date: ${formattedDisplay}. Tap to open calendar picker.`}
        style={({ pressed }) => [
          styles.pickerTrigger,
          Boolean(errorText) && styles.pickerTriggerError,
          pressed && styles.pickerTriggerPressed,
        ]}
      >
        <View style={styles.triggerLeft}>
          <Calendar size={18} color={COLORS.primary} />
          <AppText variant="body" weight="medium" style={styles.triggerText}>
            {formattedDisplay}
          </AppText>
        </View>
        <ChevronDown size={18} color={COLORS.textSecondary} />
      </Pressable>

      {/* Quick Calendar Presets (No 30-day approximation — uses true calendar month/year math) */}
      <View style={styles.quickPresetsRow}>
        <Pressable
          onPress={() => onChangeDate(todayStr)}
          accessibilityRole="button"
          accessibilityLabel="Set renewal date to Today"
          style={[
            styles.presetChip,
            value === todayStr && styles.presetChipActive,
          ]}
        >
          <AppText
            variant="caption"
            weight="semibold"
            color={value === todayStr ? COLORS.primary : COLORS.textSecondary}
          >
            Today
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => onChangeDate(nextMonthStr)}
          accessibilityRole="button"
          accessibilityLabel="Set renewal date to 1 month from today"
          style={[
            styles.presetChip,
            value === nextMonthStr && styles.presetChipActive,
          ]}
        >
          <AppText
            variant="caption"
            weight="semibold"
            color={value === nextMonthStr ? COLORS.primary : COLORS.textSecondary}
          >
            +1 Month
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => onChangeDate(nextYearStr)}
          accessibilityRole="button"
          accessibilityLabel="Set renewal date to 1 year from today"
          style={[
            styles.presetChip,
            value === nextYearStr && styles.presetChipActive,
          ]}
        >
          <AppText
            variant="caption"
            weight="semibold"
            color={value === nextYearStr ? COLORS.primary : COLORS.textSecondary}
          >
            +1 Year
          </AppText>
        </Pressable>

        <Pressable
          onPress={() => setShowManualInput((prev) => !prev)}
          accessibilityRole="button"
          accessibilityLabel="Toggle manual YYYY-MM-DD date entry"
          style={[styles.presetChip, showManualInput && styles.presetChipActive]}
        >
          <AppText
            variant="caption"
            weight="semibold"
            color={showManualInput ? COLORS.primary : COLORS.textSecondary}
          >
            Type YYYY-MM-DD
          </AppText>
        </Pressable>
      </View>

      {/* Native DateTimePicker */}
      {showNativePicker ? (
        <View style={styles.nativePickerContainer}>
          <DateTimePicker
            value={pickerDateValue}
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            minimumDate={minimumPickerDate}
            onChange={handleNativePickerChange}
          />
          {Platform.OS === 'ios' ? (
            <AppButton
              title="Done"
              onPress={() => setShowNativePicker(false)}
              variant="secondary"
              size="md"
              fullWidth
            />
          ) : null}
        </View>
      ) : null}

      {/* Accessible Manual YYYY-MM-DD Input Option */}
      {showManualInput ? (
        <View style={styles.manualInputBox}>
          <AppInput
            label="Calendar date (YYYY-MM-DD)"
            placeholder="YYYY-MM-DD"
            value={value}
            onChangeText={onChangeDate}
            autoCapitalize="none"
            autoCorrect={false}
            helperText="Stored as local calendar date YYYY-MM-DD without timezone shift"
          />
        </View>
      ) : null}

      {errorText ? (
        <AppText
          variant="caption"
          color={COLORS.danger}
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
    marginBottom: SPACING.xs,
  },
  label: {
    marginBottom: SPACING.xs,
  },
  pickerTrigger: {
    minHeight: LAYOUT.minTouchTarget,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerTriggerError: {
    borderColor: COLORS.danger,
  },
  pickerTriggerPressed: {
    opacity: 0.85,
  },
  triggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: SPACING.xs,
  },
  triggerText: {
    marginLeft: SPACING.xs,
  },
  quickPresetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  presetChip: {
    minHeight: 36,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChipActive: {
    backgroundColor: COLORS.lightPurple,
    borderColor: COLORS.primary,
  },
  nativePickerContainer: {
    marginTop: SPACING.sm,
    padding: SPACING.xs,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  manualInputBox: {
    marginTop: SPACING.sm,
  },
  errorText: {
    marginTop: SPACING.xxs,
  },
});
