import { CreditCard, Plus } from 'lucide-react-native';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../constants';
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
  return (
    <AppCard variant="surface" style={[styles.card, style]}>
      <View style={styles.iconCircle}>
        <CreditCard size={28} color={COLORS.primary} />
      </View>

      <AppText variant="title" weight="bold" align="center" style={styles.title}>
        No subscriptions yet
      </AppText>

      <AppText
        variant="bodySmall"
        color={COLORS.textSecondary}
        align="center"
        style={styles.description}
      >
        Add your first subscription to see your recurring spending and upcoming renewals.
      </AppText>

      <View style={styles.buttonContainer}>
        <AppButton
          title="Add your first subscription"
          onPress={onPressAddFirstSubscription}
          variant="primary"
          size="lg"
          leftIcon={<Plus size={18} color={COLORS.white} />}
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
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.lightPurple,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    marginBottom: SPACING.xs,
  },
  description: {
    maxWidth: 300,
    marginBottom: SPACING.lg,
  },
  buttonContainer: {
    width: '100%',
    alignItems: 'center',
  },
});
