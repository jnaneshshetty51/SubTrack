import { IndianRupee } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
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
  const { colors } = useTheme();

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
        leftAdornment={<IndianRupee size={18} color={colors.textTertiary} />}
        rightAdornment={
          <View
            style={[
              styles.currencyBadge,
              { backgroundColor: colors.lightPurple },
            ]}
          >
            <AppText variant="caption" weight="semibold" color={colors.primary}>
              INR · ₹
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
    paddingHorizontal: SPACING.xs + 2,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
});
