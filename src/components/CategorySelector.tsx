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
import { LAYOUT, RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { SubscriptionCategory } from '../types';
import { AppText } from './AppText';

export interface CategorySelectorProps {
  selectedCategory: SubscriptionCategory;
  onSelectCategory: (category: SubscriptionCategory) => void;
  errorText?: string;
}

function renderCategoryChipIcon(
  category: SubscriptionCategory,
  color: string
): React.ReactNode {
  const size = 15;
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
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <FolderKanban size={15} color={colors.primary} />
        <AppText variant="bodySmall" weight="semibold" style={styles.labelText}>
          Category
        </AppText>
      </View>

      <View style={styles.chipGrid} accessibilityRole="radiogroup">
        {CATEGORY_OPTIONS.map((option) => {
          const selected = selectedCategory === option.value;
          const iconColor = selected ? colors.primary : colors.textSecondary;
          return (
            <Pressable
              key={option.value}
              onPress={() => onSelectCategory(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`Category ${option.label}`}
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
              <View style={styles.iconWrapper}>
                {renderCategoryChipIcon(option.value, iconColor)}
              </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipPressed: {
    opacity: 0.85,
  },
  iconWrapper: {
    marginRight: 6,
  },
  errorText: {
    marginTop: SPACING.xxs,
  },
});
