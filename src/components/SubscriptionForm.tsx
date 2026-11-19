import { AlertCircle } from 'lucide-react-native';
import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LAYOUT, RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import {
  BillingCycle,
  BillingUnit,
  SubscriptionCategory,
  SubscriptionFormErrors,
  SubscriptionFormField,
  SubscriptionFormValues,
} from '../types';
import { AmountInput } from './AmountInput';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppText } from './AppText';
import { BillingCycleSelector } from './BillingCycleSelector';
import { CancellationNotesInput } from './CancellationNotesInput';
import { CategorySelector } from './CategorySelector';
import { ReminderSelector } from './ReminderSelector';
import { RenewalDatePicker } from './RenewalDatePicker';
import { SubscriptionNameInput } from './SubscriptionNameInput';

export interface SubscriptionFormProps {
  mode?: 'create' | 'edit';
  values: SubscriptionFormValues;
  errors: SubscriptionFormErrors;
  submitError?: string | null;
  isSubmitting?: boolean;
  isFormValid?: boolean;
  submitLabel?: string;
  headerContent?: React.ReactNode;
  onUpdateField: <K extends keyof SubscriptionFormValues>(
    field: K,
    value: SubscriptionFormValues[K]
  ) => void;
  onSelectBillingCycle: (cycle: BillingCycle) => void;
  onChangeCustomInterval: (interval: string) => void;
  onSelectCustomUnit: (unit: BillingUnit) => void;
  onSelectCategory: (category: SubscriptionCategory) => void;
  onSelectReminderDays: (days: number) => void;
  onBlurField?: (field: SubscriptionFormField) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

export function SubscriptionForm({
  mode = 'create',
  values,
  errors,
  submitError = null,
  isSubmitting = false,
  isFormValid = true,
  submitLabel = 'Save subscription',
  headerContent,
  onUpdateField,
  onSelectBillingCycle,
  onChangeCustomInterval,
  onSelectCustomUnit,
  onSelectCategory,
  onSelectReminderDays,
  onBlurField,
  onSubmit,
  onCancel,
}: SubscriptionFormProps): React.JSX.Element {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={[styles.keyboardContainer, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {headerContent}

        <AppText
          variant="overline"
          color={colors.textTertiary}
          style={styles.sectionOverline}
        >
          Billing details
        </AppText>
        <AppCard variant="elevated" style={styles.sectionCard}>
          <SubscriptionNameInput
            value={values.name}
            onChangeText={(text) => onUpdateField('name', text)}
            onBlur={() => onBlurField?.('name')}
            errorText={errors.name}
          />

          <AmountInput
            value={values.amount}
            onChangeText={(text) => onUpdateField('amount', text)}
            onBlur={() => onBlurField?.('amount')}
            errorText={errors.amount}
          />

          <BillingCycleSelector
            selectedCycle={values.billingCycle}
            customInterval={values.customInterval}
            customUnit={values.customUnit}
            onSelectCycle={onSelectBillingCycle}
            onChangeCustomInterval={onChangeCustomInterval}
            onSelectCustomUnit={onSelectCustomUnit}
            errorText={errors.customInterval ?? errors.billingCycle}
          />

          <RenewalDatePicker
            value={values.nextRenewalDate}
            onChangeDate={(dateStr) =>
              onUpdateField('nextRenewalDate', dateStr)
            }
            mode={mode}
            errorText={errors.nextRenewalDate}
          />
        </AppCard>

        <AppText
          variant="overline"
          color={colors.textTertiary}
          style={styles.sectionOverline}
        >
          Category, reminders & notes
        </AppText>
        <AppCard variant="elevated" style={styles.sectionCard}>
          <CategorySelector
            selectedCategory={values.category}
            onSelectCategory={onSelectCategory}
            errorText={errors.category}
          />

          <ReminderSelector
            selectedReminderDays={values.reminderDays}
            onSelectReminderDays={onSelectReminderDays}
            errorText={errors.reminderDays}
          />

          <CancellationNotesInput
            notes={values.cancellationNotes}
            cancellationUrl={values.cancellationUrl}
            onChangeNotes={(text) => onUpdateField('cancellationNotes', text)}
            onChangeCancellationUrl={(url) =>
              onUpdateField('cancellationUrl', url)
            }
            notesErrorText={errors.cancellationNotes}
            urlErrorText={errors.cancellationUrl}
          />
        </AppCard>

        {submitError ? (
          <View
            style={[
              styles.errorBanner,
              {
                backgroundColor: colors.dangerLight,
                borderColor: colors.danger,
              },
            ]}
            accessibilityRole="alert"
          >
            <AlertCircle size={18} color={colors.danger} />
            <AppText
              variant="bodySmall"
              color={colors.danger}
              style={styles.errorBannerText}
            >
              {submitError}
            </AppText>
          </View>
        ) : null}
      </ScrollView>

      {/* Sticky Safe-Area Bottom Action Bar */}
      <View
        style={[
          styles.stickyFooter,
          shadows.md,
          {
            backgroundColor: colors.surfaceElevated,
            borderTopColor: colors.borderSubtle,
            paddingBottom: Math.max(insets.bottom, SPACING.md),
          },
        ]}
      >
        <AppButton
          title={submitLabel}
          onPress={onSubmit}
          variant="primary"
          size="lg"
          fullWidth
          loading={isSubmitting}
          disabled={isSubmitting || !isFormValid}
          accessibilityLabel={submitLabel}
        />
        <AppButton
          title="Cancel"
          onPress={onCancel}
          variant="ghost"
          size="sm"
          fullWidth
          disabled={isSubmitting}
          style={styles.cancelButton}
          accessibilityLabel="Cancel"
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: LAYOUT.screenPaddingHorizontal,
    paddingTop: LAYOUT.screenPaddingVertical,
    paddingBottom: SPACING.xl,
  },
  sectionOverline: {
    marginBottom: SPACING.xs,
    marginLeft: 4,
  },
  sectionCard: {
    marginBottom: SPACING.lg,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
  },
  errorBannerText: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
  stickyFooter: {
    borderTopWidth: 1,
    paddingHorizontal: LAYOUT.screenPaddingHorizontal,
    paddingTop: SPACING.sm,
  },
  cancelButton: {
    marginTop: 4,
  },
});
