import { ChevronRight, Sparkles } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import {
  POPULAR_SERVICE_PRESETS,
  ServicePreset,
} from '../services/receiptParser';
import { AppText } from './AppText';
import { renderSubscriptionCategoryIcon } from './SubscriptionCard';

export interface QuickPresetsBarProps {
  selectedPresetId?: string | null;
  onSelectPreset: (preset: ServicePreset) => void;
  onPressSmartImport: () => void;
}

export function QuickPresetsBar({
  selectedPresetId = null,
  onSelectPreset,
  onPressSmartImport,
}: QuickPresetsBarProps): React.JSX.Element {
  const { colors, shadows } = useTheme();

  return (
    <View style={styles.container}>
      {/* Smart SMS / Email Paste Trigger Card */}
      <Pressable
        onPress={onPressSmartImport}
        accessibilityRole="button"
        accessibilityLabel="Import from SMS or email receipt"
        style={({ pressed }) => [
          styles.importBanner,
          shadows.sm,
          {
            backgroundColor: colors.primarySoft,
            borderColor: colors.lightPurple,
          },
          pressed && styles.pressed,
        ]}
      >
        <View
          style={[styles.importIconBox, { backgroundColor: colors.primary }]}
        >
          <Sparkles size={17} color={colors.white} />
        </View>
        <View style={styles.importTextCol}>
          <AppText
            variant="bodySmall"
            weight="bold"
            color={colors.textPrimary}
          >
            Paste SMS or email receipt
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            Auto-fill from bank / UPI AutoPay SMS · 100% offline
          </AppText>
        </View>
        <ChevronRight size={18} color={colors.primary} />
      </Pressable>

      {/* Popular Service Presets */}
      <AppText
        variant="overline"
        color={colors.textTertiary}
        style={styles.presetsLabel}
      >
        Quick-add popular plans
      </AppText>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.presetsScroll}
        keyboardShouldPersistTaps="handled"
      >
        {POPULAR_SERVICE_PRESETS.map((preset) => {
          const isSelected = selectedPresetId === preset.id;
          return (
            <Pressable
              key={preset.id}
              onPress={() => onSelectPreset(preset)}
              accessibilityRole="button"
              accessibilityLabel={`Quick fill ${preset.name}, ₹${preset.amount}`}
              style={({ pressed }) => [
                styles.presetPill,
                shadows.sm,
                {
                  backgroundColor: isSelected
                    ? colors.lightPurple
                    : colors.card,
                  borderColor: isSelected
                    ? colors.primary
                    : colors.borderSubtle,
                },
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.presetIconWrap,
                  {
                    backgroundColor: isSelected
                      ? colors.primary
                      : colors.primarySoft,
                  },
                ]}
              >
                {renderSubscriptionCategoryIcon(
                  preset.category,
                  isSelected ? colors.white : colors.primary,
                  14
                )}
              </View>
              <View>
                <AppText
                  variant="caption"
                  weight="semibold"
                  color={isSelected ? colors.primary : colors.textPrimary}
                >
                  {preset.shortName}
                </AppText>
                <AppText
                  variant="caption"
                  color={colors.textSecondary}
                  numeric
                  style={styles.presetPrice}
                >
                  ₹{preset.amount}
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: SPACING.lg,
  },
  importBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.sm + 2,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    marginBottom: SPACING.md,
  },
  importIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  importTextCol: {
    flex: 1,
    paddingRight: SPACING.xs,
  },
  presetsLabel: {
    marginBottom: SPACING.xs,
    marginLeft: 4,
  },
  presetsScroll: {
    gap: SPACING.xs,
    paddingVertical: 2,
  },
  presetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.xs,
  },
  presetIconWrap: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetPrice: {
    fontSize: 11,
    lineHeight: 14,
  },
  pressed: {
    opacity: 0.82,
  },
});
