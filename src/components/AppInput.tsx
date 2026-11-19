import React, { useState } from 'react';
import {
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { LAYOUT, RADIUS, SPACING, TYPOGRAPHY } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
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
  const { colors } = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <AppText
          variant="bodySmall"
          weight="semibold"
          color={colors.textPrimary}
          style={styles.label}
        >
          {label}
        </AppText>
      ) : null}

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: isFocused ? colors.card : colors.surface,
            borderColor: errorText
              ? colors.danger
              : isFocused
              ? colors.primary
              : colors.border,
          },
          isFocused && styles.inputWrapperFocused,
          multiline && styles.multilineWrapper,
        ]}
      >
        {leftAdornment ? (
          <View style={styles.leftAdornment}>{leftAdornment}</View>
        ) : null}
        <TextInput
          placeholderTextColor={colors.textTertiary}
          multiline={multiline}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            { color: colors.textPrimary },
            multiline && styles.multilineInput,
            style,
          ]}
          {...rest}
        />
        {rightAdornment ? (
          <View style={styles.rightAdornment}>{rightAdornment}</View>
        ) : null}
      </View>

      {errorText ? (
        <AppText
          variant="caption"
          color={colors.danger}
          style={styles.feedbackText}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
        >
          {errorText}
        </AppText>
      ) : helperText ? (
        <AppText
          variant="caption"
          color={colors.textSecondary}
          style={styles.feedbackText}
        >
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
  },
  inputWrapper: {
    minHeight: LAYOUT.minTouchTarget + 2,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputWrapperFocused: {
    borderWidth: 1.5,
  },
  multilineWrapper: {
    minHeight: 100,
    alignItems: 'flex-start',
    paddingVertical: SPACING.sm,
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
    paddingVertical: SPACING.xs,
  },
  multilineInput: {
    textAlignVertical: 'top',
    minHeight: 74,
  },
  feedbackText: {
    marginTop: 6,
  },
});
