import { CalendarClock } from 'lucide-react-native';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, SPACING } from '../constants';
import { UpcomingRenewalItem } from '../services/billing';
import { Subscription } from '../types';
import { EmptyState } from './EmptyState';
import { SectionHeader } from './SectionHeader';
import { SubscriptionCard } from './SubscriptionCard';

export interface UpcomingRenewalsListProps {
  items: ReadonlyArray<UpcomingRenewalItem>;
  onPressViewAll: () => void;
  onPressSubscription?: (subscription: Subscription) => void;
  style?: StyleProp<ViewStyle>;
}

export function UpcomingRenewalsList({
  items,
  onPressViewAll,
  onPressSubscription,
  style,
}: UpcomingRenewalsListProps): React.JSX.Element {
  return (
    <View style={[styles.container, style]}>
      <SectionHeader
        title="Upcoming renewals"
        subtitle="Next 5 scheduled occurrences"
        actionLabel="View all"
        onActionPress={onPressViewAll}
      />

      {items.length > 0 ? (
        <View>
          {items.map((item) => (
            <SubscriptionCard
              key={item.subscription.id}
              subscription={item.subscription}
              renewalEvaluation={item.renewal}
              formattedAmount={item.formattedOriginalAmount}
              formattedFrequency={item.formattedFrequency}
              onPress={onPressSubscription}
            />
          ))}
        </View>
      ) : (
        <EmptyState
          icon={<CalendarClock size={24} color={COLORS.primary} />}
          title="No active renewals"
          description="Your active subscriptions will appear here sorted by their next renewal date."
          actionLabel="View all subscriptions"
          onActionPress={onPressViewAll}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: SPACING.lg,
  },
});
