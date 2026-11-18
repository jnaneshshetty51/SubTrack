import {
  Briefcase,
  Cloud,
  Dumbbell,
  FolderKanban,
  GraduationCap,
  Layers,
  Music,
  ShoppingBag,
  Tv,
  Zap,
} from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CATEGORY_OPTIONS } from '../constants/app';
import { COLORS, LAYOUT, RADIUS, SPACING } from '../constants/theme';
import { SubscriptionCategory } from '../types';
import { AppText } from './AppText';

export interface CategorySelectorProps {
  selectedCategory: SubscriptionCategory;
  onSelectCategory: (category: SubscriptionCategory) => void;
  errorText?: string;
}

function renderCategoryChipIcon(
  category: SubscriptionCategory,
  selected: boolean
): React.ReactNode {
  const color = selected ? COLORS.primary : COLORS.textSecondary;
  const size = 16;

  switch (category) {
    case 'entertainment':
      return <Tv size={size} color={color} />;
    case 'music':
      return <Music size={size} color={color} />;
    case 'productivity':
      return <Briefcase size={size} color={color} />;
    case 'cloud_storage':
      return <Cloud size={size} color={color} />;
    case 'education':
      return <GraduationCap size={size} color={color} />;
    case 'fitness':
      return <Dumbbell size={size} color={color} />;
    case 'shopping':
      return <ShoppingBag size={size} color={color} />;
    case 'utilities':
      return <Zap size={size} color={color} />;
    case 'other':
    default:
      return <Layers size={size} color={color} />;
  }
}

export function CategorySelector({
  selectedCategory,
  onSelectCategory,
  errorText,
}: CategorySelectorProps): React.JSX.Element {
  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <FolderKanban size={16} color={COLORS.primary} />
        <AppText variant="bodySmall" weight="semibold" style={styles.labelText}>
          Category
        </AppText>
      </View>

      <View style={styles.chipGrid} accessibilityRole="radiogroup">
        {CATEGORY_OPTIONS.map((option) => {
          const selected = selectedCategory === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onSelectCategory(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`Category ${option.label}`}
              style={({ pressed }) => [
                styles.chip,
                selected && styles.chipSelected,
                pressed && styles.chipPressed,
              ]}
            >
              <View style={styles.iconWrapper}>
                {renderCategoryChipIcon(option.value, selected)}
              </View>
              <AppText
                variant="bodySmall"
                weight={selected ? 'semibold' : 'regular'}
                color={selected ? COLORS.primary : COLORS.textPrimary}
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
    minHeight: LAYOUT.minTouchTarget,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: {
    backgroundColor: COLORS.lightPurple,
    borderColor: COLORS.primary,
  },
  chipPressed: {
    opacity: 0.85,
  },
  iconWrapper: {
    marginRight: SPACING.xs,
  },
  errorText: {
    marginTop: SPACING.xxs,
  },
});
