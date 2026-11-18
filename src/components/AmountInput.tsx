import { IndianRupee } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { AppInput } from './AppInput';
import { AppText } from './AppText';

export interface AmountInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  errorText?: string;
}

export function AmountInput({
  value,
  onChangeText,
  onBlur,
  errorText,
}: AmountInputProps): React.JSX.Element {
  return (
    <View style={styles.container}>
      <AppInput
        label="Amount"
        placeholder="0.00"
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        errorText={errorText}
        helperText="Default currency: Indian Rupee (₹) — up to 2 decimal places"
        keyboardType="decimal-pad"
        returnKeyType="done"
        leftAdornment={<IndianRupee size={18} color={COLORS.textSecondary} />}
        rightAdornment={
          <View style={styles.currencyBadge}>
            <AppText variant="caption" weight="semibold" color={COLORS.primary}>
              INR (₹)
            </AppText>
          </View>
        }
        accessibilityLabel="Amount in Indian Rupees"
        accessibilityHint="Enter the billing amount in INR, for example 649 or 199.50"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: SPACING.md,
  },
  currencyBadge: {
    backgroundColor: COLORS.lightPurple,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
});
