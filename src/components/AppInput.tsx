import React, { useState } from 'react';
import {
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS, LAYOUT, RADIUS, SPACING, TYPOGRAPHY } from '../constants';
import { AppText } from './AppText';

export interface AppInputProps extends TextInputProps {
  label?: string;
  helperText?: string;
  errorText?: string;
  leftAdornment?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

export function AppInput({
  label,
  helperText,
  errorText,
  leftAdornment,
  rightAdornment,
  containerStyle,
  style,
  multiline,
  onFocus,
  onBlur,
  ...rest
}: AppInputProps): React.JSX.Element {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <AppText variant="bodySmall" weight="semibold" style={styles.label}>
          {label}
        </AppText>
      ) : null}

      <View
        style={[
          styles.inputWrapper,
          multiline && styles.multilineWrapper,
          isFocused && styles.inputWrapperFocused,
          Boolean(errorText) && styles.inputWrapperError,
        ]}
      >
        {leftAdornment ? <View style={styles.leftAdornment}>{leftAdornment}</View> : null}
        <TextInput
          placeholderTextColor={COLORS.textSecondary}
          multiline={multiline}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, multiline && styles.multilineInput, style]}
          {...rest}
        />
        {rightAdornment ? <View style={styles.rightAdornment}>{rightAdornment}</View> : null}
      </View>

      {errorText ? (
        <AppText
          variant="caption"
          color={COLORS.danger}
          style={styles.feedbackText}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {errorText}
        </AppText>
      ) : helperText ? (
        <AppText variant="caption" color={COLORS.textSecondary} style={styles.feedbackText}>
          {helperText}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  label: {
    marginBottom: SPACING.xs,
    color: COLORS.textPrimary,
  },
  inputWrapper: {
    minHeight: LAYOUT.minTouchTarget,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  multilineWrapper: {
    minHeight: 96,
    alignItems: 'flex-start',
    paddingVertical: SPACING.sm,
  },
  inputWrapperFocused: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.background,
  },
  inputWrapperError: {
    borderColor: COLORS.danger,
  },
  leftAdornment: {
    marginRight: SPACING.xs,
  },
  rightAdornment: {
    marginLeft: SPACING.xs,
  },
  input: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily,
    fontSize: TYPOGRAPHY.sizes.body,
    color: COLORS.textPrimary,
    paddingVertical: SPACING.xs,
  },
  multilineInput: {
    textAlignVertical: 'top',
    minHeight: 72,
  },
  feedbackText: {
    marginTop: SPACING.xxs,
  },
});
