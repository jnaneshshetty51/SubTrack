import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import React, { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppText,
  QuickPresetsBar,
  SmartImportSheet,
  SubscriptionForm,
  useToast,
} from '../../src/components';
import { LAYOUT, RADIUS, SPACING } from '../../src/constants';
import {
  useSubscriptionForm,
  useSubscriptions,
  useTheme,
} from '../../src/hooks';
import {
  ParsedReceiptResult,
  ServicePreset,
} from '../../src/services/receiptParser';
import { CreateSubscriptionInput } from '../../src/types';
import {
  advanceRenewalCalendarDate,
  getTodayCalendarDateString,
  UNSAVED_CHANGES_DIALOG_CONFIG,
} from '../../src/utils';

export default function AddSubscriptionScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { create } = useSubscriptions();

  const [smartImportOpen, setSmartImportOpen] = useState<boolean>(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);

  const hasNavigatedAfterSaveRef = useRef<boolean>(false);

  const handleSaveToDatabase = useCallback(
    async (payload: CreateSubscriptionInput) => {
      await create(payload);
    },
    [create]
  );

  const {
    values,
    errors,
    submitError,
    isSubmitting,
    isFormValid,
    hasUnsavedChanges,
    updateField,
    applyPatch,
    setBillingCycle,
    setCustomInterval,
    setCustomUnit,
    setCategory,
    setReminderDays,
    validateFieldOnBlur,
    validateAndSubmit,
  } = useSubscriptionForm({
    mode: 'create',
    onSave: handleSaveToDatabase,
  });

  const disablePrevention = usePreventRemove(hasUnsavedChanges, ({ repeat }) => {
    Alert.alert(
      UNSAVED_CHANGES_DIALOG_CONFIG.title,
      UNSAVED_CHANGES_DIALOG_CONFIG.message,
      [
        {
          text: UNSAVED_CHANGES_DIALOG_CONFIG.keepEditingLabel,
          style: 'cancel',
        },
        {
          text: UNSAVED_CHANGES_DIALOG_CONFIG.discardLabel,
          style: 'destructive',
          onPress: () => {
            disablePrevention();
            repeat();
          },
        },
      ]
    );
  });

  const navigateBackSafely = useCallback(() => {
    if (hasNavigatedAfterSaveRef.current) {
      return;
    }
    hasNavigatedAfterSaveRef.current = true;
    disablePrevention();

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  }, [disablePrevention, router]);

  const handleRequestClose = useCallback(() => {
    if (isSubmitting) {
      return;
    }

    if (!hasUnsavedChanges) {
      navigateBackSafely();
      return;
    }

    if (router.canGoBack()) {
      router.back();
      return;
    }

    Alert.alert(
      UNSAVED_CHANGES_DIALOG_CONFIG.title,
      UNSAVED_CHANGES_DIALOG_CONFIG.message,
      [
        {
          text: UNSAVED_CHANGES_DIALOG_CONFIG.keepEditingLabel,
          style: 'cancel',
        },
        {
          text: UNSAVED_CHANGES_DIALOG_CONFIG.discardLabel,
          style: 'destructive',
          onPress: navigateBackSafely,
        },
      ]
    );
  }, [isSubmitting, hasUnsavedChanges, router, navigateBackSafely]);

  const handleSelectPreset = useCallback(
    (preset: ServicePreset) => {
      setSelectedPresetId(preset.id);
      const today = getTodayCalendarDateString();
      const suggestedRenewal = advanceRenewalCalendarDate(
        today,
        preset.billingInterval,
        preset.billingUnit
      );
      applyPatch({
        name: preset.name,
        amount: preset.amount,
        category: preset.category,
        billingCycle: preset.billingCycle,
        customInterval: String(preset.billingInterval),
        customUnit: preset.billingUnit,
        nextRenewalDate: suggestedRenewal,
        cancellationUrl: preset.cancellationUrl,
      });
      showToast({ message: `Filled ${preset.name} preset`, type: 'info' });
    },
    [applyPatch, showToast]
  );

  const handleApplyParsedReceipt = useCallback(
    (parsed: ParsedReceiptResult) => {
      setSelectedPresetId(parsed.detectedPresetId);
      applyPatch({
        ...(parsed.name ? { name: parsed.name } : {}),
        ...(parsed.amount ? { amount: parsed.amount } : {}),
        ...(parsed.category ? { category: parsed.category } : {}),
        ...(parsed.billingCycle ? { billingCycle: parsed.billingCycle } : {}),
        ...(parsed.billingInterval
          ? { customInterval: String(parsed.billingInterval) }
          : {}),
        ...(parsed.billingUnit ? { customUnit: parsed.billingUnit } : {}),
        ...(parsed.nextRenewalDate
          ? { nextRenewalDate: parsed.nextRenewalDate }
          : {}),
        ...(parsed.cancellationUrl
          ? { cancellationUrl: parsed.cancellationUrl }
          : {}),
      });
      showToast({
        message: `Auto-filled ${parsed.matchedFields.length} fields from receipt`,
        type: 'success',
      });
    },
    [applyPatch, showToast]
  );

  const handleSubmit = useCallback(async () => {
    const saved = await validateAndSubmit();
    if (saved) {
      showToast({ message: 'Subscription saved', type: 'success' });
      navigateBackSafely();
    }
  }, [validateAndSubmit, navigateBackSafely, showToast]);

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <Stack.Screen
        options={{
          title: 'Add subscription',
          headerLeft: () => (
            <Pressable
              onPress={handleRequestClose}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={styles.headerBackButton}
            >
              <ArrowLeft size={20} color={colors.textPrimary} />
            </Pressable>
          ),
        }}
      />

      <SubscriptionForm
        mode="create"
        values={values}
        errors={errors}
        submitError={submitError}
        isSubmitting={isSubmitting}
        isFormValid={isFormValid}
        submitLabel="Save subscription"
        headerContent={
          <View>
            <View style={styles.introBlock}>
              <AppText variant="heading" weight="bold">
                New subscription
              </AppText>
              <AppText variant="bodySmall" color={colors.textSecondary}>
                Pick a preset, paste a bank SMS, or enter details manually.
              </AppText>
            </View>
            <QuickPresetsBar
              selectedPresetId={selectedPresetId}
              onSelectPreset={handleSelectPreset}
              onPressSmartImport={() => setSmartImportOpen(true)}
            />
          </View>
        }
        onUpdateField={updateField}
        onSelectBillingCycle={setBillingCycle}
        onChangeCustomInterval={setCustomInterval}
        onSelectCustomUnit={setCustomUnit}
        onSelectCategory={setCategory}
        onSelectReminderDays={setReminderDays}
        onBlurField={validateFieldOnBlur}
        onSubmit={() => {
          void handleSubmit();
        }}
        onCancel={handleRequestClose}
      />

      <SmartImportSheet
        visible={smartImportOpen}
        onClose={() => setSmartImportOpen(false)}
        onApplyParsedReceipt={handleApplyParsedReceipt}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerBackButton: {
    width: LAYOUT.minTouchTarget,
    height: LAYOUT.minTouchTarget,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introBlock: {
    marginBottom: SPACING.md,
  },
});
