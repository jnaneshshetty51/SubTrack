import { Stack, useRouter } from 'expo-router';
import { AlertCircle } from 'lucide-react-native';
import React from 'react';
import { COLORS } from '../src/constants';
import { EmptyState, ScreenContainer } from '../src/components';

export default function NotFoundScreen(): React.JSX.Element {
  const router = useRouter();

  return (
    <ScreenContainer scrollable={false}>
      <Stack.Screen options={{ title: 'Screen Not Found' }} />
      <EmptyState
        icon={<AlertCircle size={26} color={COLORS.primary} />}
        title="Screen not found"
        description="The requested screen does not exist in SubTicker."
        actionLabel="Return to Home"
        onActionPress={() => router.replace('/(tabs)')}
      />
    </ScreenContainer>
  );
}
