import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MAX_SUBSCRIPTION_NAME_LENGTH } from '../constants/app';
import { SPACING } from '../constants/theme';
import { AppInput } from './AppInput';

export interface SubscriptionNameInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  errorText?: string;
}

export function SubscriptionNameInput({
  value,
  onChangeText,
  onBlur,
  errorText,
}: SubscriptionNameInputProps): React.JSX.Element {
  const charCount = Array.from(value.trim()).length;

  return (
    <View style={styles.container}>
      <AppInput
        label="Subscription name"
        placeholder="e.g. Netflix, Spotify, iCloud"
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        errorText={errorText}
        helperText={`${charCount}/${MAX_SUBSCRIPTION_NAME_LENGTH} characters`}
        maxLength={120}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="next"
        accessibilityLabel="Subscription name"
        accessibilityHint="Enter the name of the subscription service"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: SPACING.md,
  },
});
