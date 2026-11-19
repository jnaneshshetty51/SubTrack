import { Repeat } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  BILLING_CYCLE_OPTIONS,
  CUSTOM_BILLING_UNIT_OPTIONS,
} from '../constants/app';
import { LAYOUT, RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { BillingCycle, BillingUnit } from '../types';
import { AppInput } from './AppInput';
import { AppText } from './AppText';

export interface BillingCycleSelectorProps {
  selectedCycle: BillingCycle;
  customInterval: string;
  customUnit: BillingUnit;
  onSelectCycle: (cycle: BillingCycle) => void;
  onChangeCustomInterval: (interval: string) => void;
  onSelectCustomUnit: (unit: BillingUnit) => void;
  errorText?: string;
}

export function BillingCycleSelector({
  selectedCycle,
  customInterval,
  customUnit,
  onSelectCycle,
  onChangeCustomInterval,
  onSelectCustomUnit,
  errorText,
}: BillingCycleSelectorProps): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Repeat size={15} color={colors.primary} />
        <AppText variant="bodySmall" weight="semibold" style={styles.labelText}>
          Billing cycle
        </AppText>
      </View>

      <View style={styles.chipGrid} accessibilityRole="radiogroup">
        {BILLING_CYCLE_OPTIONS.map((option) => {
          const selected = selectedCycle === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onSelectCycle(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`Billing cycle ${option.label}`}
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

      {selectedCycle === 'custom' ? (
        <View
          style={[
            styles.customBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <AppText
            variant="caption"
            weight="semibold"
            color={colors.textSecondary}
            style={styles.customTitle}
          >
            Custom billing frequency
          </AppText>

          <View style={styles.customRow}>
            <View style={styles.intervalInputWrapper}>
              <AppInput
                label="Repeat every"
                placeholder="2"
                value={customInterval}
                onChangeText={onChangeCustomInterval}
                keyboardType="number-pad"
                maxLength={3}
                accessibilityLabel="Custom billing interval number"
              />
            </View>

            <View style={styles.unitSelectorColumn}>
              <AppText
                variant="bodySmall"
                weight="semibold"
                style={styles.unitLabel}
              >
                Unit
              </AppText>
              <View style={styles.unitRow}>
                {CUSTOM_BILLING_UNIT_OPTIONS.map((unitOption) => {
                  const isUnitSelected = customUnit === unitOption.value;
                  return (
                    <Pressable
                      key={unitOption.value}
                      onPress={() => onSelectCustomUnit(unitOption.value)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isUnitSelected }}
                      accessibilityLabel={`Custom unit ${unitOption.label}`}
                      style={[
                        styles.unitChip,
                        {
                          backgroundColor: isUnitSelected
                            ? colors.lightPurple
                            : colors.card,
                          borderColor: isUnitSelected
                            ? colors.primary
                            : colors.border,
                        },
                      ]}
                    >
                      <AppText
                        variant="caption"
                        weight={isUnitSelected ? 'semibold' : 'regular'}
                        color={
                          isUnitSelected ? colors.primary : colors.textPrimary
                        }
                      >
                        {unitOption.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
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
  customBox: {
    marginTop: SPACING.sm,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  customTitle: {
    marginBottom: SPACING.xs,
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  intervalInputWrapper: {
    width: 110,
  },
  unitSelectorColumn: {
    flex: 1,
  },
  unitLabel: {
    marginBottom: SPACING.xs,
  },
  unitRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xxs,
  },
  unitChip: {
    minHeight: LAYOUT.minTouchTarget - 4,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    marginTop: SPACING.xxs,
  },
});
