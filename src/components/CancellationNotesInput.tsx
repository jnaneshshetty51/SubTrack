import { FileText, Link2 } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MAX_CANCELLATION_NOTES_LENGTH } from '../constants/app';
import { SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { AppInput } from './AppInput';

export interface CancellationNotesInputProps {
  notes: string;
  cancellationUrl: string;
  onChangeNotes: (notes: string) => void;
  onChangeCancellationUrl: (url: string) => void;
  notesErrorText?: string;
  urlErrorText?: string;
}

export function CancellationNotesInput({
  notes,
  cancellationUrl,
  onChangeNotes,
  onChangeCancellationUrl,
  notesErrorText,
  urlErrorText,
}: CancellationNotesInputProps): React.JSX.Element {
  const { colors } = useTheme();
  const charCount = Array.from(notes.trim()).length;

  return (
    <View>
      <AppInput
        label="Cancellation notes"
        placeholder="Add instructions or notes about cancelling this subscription."
        value={notes}
        onChangeText={onChangeNotes}
        errorText={notesErrorText}
        helperText={`Optional (${charCount}/${MAX_CANCELLATION_NOTES_LENGTH} characters)`}
        multiline
        numberOfLines={4}
        maxLength={MAX_CANCELLATION_NOTES_LENGTH + 50}
        leftAdornment={<FileText size={18} color={colors.textTertiary} />}
        containerStyle={styles.notesField}
        accessibilityLabel="Cancellation notes"
        accessibilityHint="Optional instructions or notes about cancelling this subscription"
      />

      <AppInput
        label="Cancellation URL (optional)"
        placeholder="https://example.com/account/cancel"
        value={cancellationUrl}
        onChangeText={onChangeCancellationUrl}
        errorText={urlErrorText}
        helperText="Optional HTTP or HTTPS link to manage or cancel your plan"
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        leftAdornment={<Link2 size={18} color={colors.textTertiary} />}
        accessibilityLabel="Cancellation URL"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  notesField: {
    marginBottom: SPACING.md,
  },
});
