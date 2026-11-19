import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Calendar, ChevronDown } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { LAYOUT, RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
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

function calendarDateStringToLocalNoonDate(dateStr: string): Date {
  const parsed = parseCalendarDate(dateStr);
  if (parsed) {
    return new Date(parsed.year, parsed.month - 1, parsed.day, 12, 0, 0, 0);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
}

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
  const { colors } = useTheme();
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

      <Pressable
        onPress={() => setShowNativePicker((prev) => !prev)}
        accessibilityRole="button"
        accessibilityLabel={`Next renewal date: ${formattedDisplay}. Tap to open calendar picker.`}
        style={({ pressed }) => [
          styles.pickerTrigger,
          {
            backgroundColor: colors.surface,
            borderColor: errorText ? colors.danger : colors.border,
          },
          pressed && styles.pickerTriggerPressed,
        ]}
      >
        <View style={styles.triggerLeft}>
          <Calendar size={18} color={colors.primary} />
          <AppText variant="body" weight="medium" style={styles.triggerText}>
            {formattedDisplay}
          </AppText>
        </View>
        <ChevronDown size={18} color={colors.textTertiary} />
      </Pressable>

      <View style={styles.quickPresetsRow}>
        {[
          {
            label: 'Today',
            active: value === todayStr,
            onPress: () => onChangeDate(todayStr),
            a11y: 'Set renewal date to Today',
          },
          {
            label: '+1 Month',
            active: value === nextMonthStr,
            onPress: () => onChangeDate(nextMonthStr),
            a11y: 'Set renewal date to 1 month from today',
          },
          {
            label: '+1 Year',
            active: value === nextYearStr,
            onPress: () => onChangeDate(nextYearStr),
            a11y: 'Set renewal date to 1 year from today',
          },
          {
            label: 'Type YYYY-MM-DD',
            active: showManualInput,
            onPress: () => setShowManualInput((prev) => !prev),
            a11y: 'Toggle manual YYYY-MM-DD date entry',
          },
        ].map((preset) => (
          <Pressable
            key={preset.label}
            onPress={preset.onPress}
            accessibilityRole="button"
            accessibilityLabel={preset.a11y}
            style={[
              styles.presetChip,
              {
                backgroundColor: preset.active
                  ? colors.lightPurple
                  : colors.surface,
                borderColor: preset.active ? colors.primary : colors.border,
              },
            ]}
          >
            <AppText
              variant="caption"
              weight="semibold"
              color={preset.active ? colors.primary : colors.textSecondary}
            >
              {preset.label}
            </AppText>
          </Pressable>
        ))}
      </View>

      {showNativePicker ? (
        <View
          style={[
            styles.nativePickerContainer,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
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
    marginBottom: SPACING.xs,
  },
  label: {
    marginBottom: SPACING.xs,
  },
  pickerTrigger: {
    minHeight: LAYOUT.minTouchTarget + 2,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    minHeight: 34,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativePickerContainer: {
    marginTop: SPACING.sm,
    padding: SPACING.xs,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  manualInputBox: {
    marginTop: SPACING.sm,
  },
  errorText: {
    marginTop: SPACING.xxs,
  },
});
