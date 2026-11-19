import { CreditCard, Plus } from 'lucide-react-native';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppText } from './AppText';

export interface EmptyDashboardStateProps {
  onPressAddFirstSubscription: () => void;
  style?: StyleProp<ViewStyle>;
}

export function EmptyDashboardState({
  onPressAddFirstSubscription,
  style,
}: EmptyDashboardStateProps): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <AppCard variant="elevated" style={[styles.card, style]}>
      <View style={[styles.iconHalo, { backgroundColor: colors.primarySoft }]}>
        <View
          style={[styles.iconCircle, { backgroundColor: colors.lightPurple }]}
        >
          <CreditCard size={26} color={colors.primary} />
        </View>
      </View>

      <AppText
        variant="title"
        weight="bold"
        align="center"
        color={colors.textPrimary}
        style={styles.title}
      >
        Start tracking effortlessly
      </AppText>

      <AppText
        variant="bodySmall"
        color={colors.textSecondary}
        align="center"
        style={styles.description}
      >
        Add your first subscription to see monthly run rates, upcoming renewal
        dates, and 30-day forecasts — 100% offline.
      </AppText>

      <View style={styles.buttonContainer}>
        <AppButton
          title="Add your first subscription"
          onPress={onPressAddFirstSubscription}
          variant="primary"
          size="lg"
          fullWidth
          leftIcon={<Plus size={18} color={colors.white} />}
          accessibilityLabel="Add your first subscription"
        />
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xxl,
    paddingHorizontal: SPACING.xl,
    marginBottom: SPACING.lg,
  },
  iconHalo: {
    width: 76,
    height: 76,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginBottom: SPACING.xs,
  },
  description: {
    maxWidth: 300,
    marginBottom: SPACING.lg,
    lineHeight: 21,
  },
  buttonContainer: {
    width: '100%',
  },
});
