import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import React, { useCallback, useRef } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, SubscriptionForm } from '../../src/components';
import { COLORS, LAYOUT, RADIUS, SPACING } from '../../src/constants';
import { useSubscriptionForm, useSubscriptions } from '../../src/hooks';
import { CreateSubscriptionInput } from '../../src/types';
import { UNSAVED_CHANGES_DIALOG_CONFIG } from '../../src/utils';

export default function AddSubscriptionScreen(): React.JSX.Element {
  const router = useRouter();
  const { create } = useSubscriptions();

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

  const handleSubmit = useCallback(async () => {
    const saved = await validateAndSubmit();
    if (saved) {
      navigateBackSafely();
    }
  }, [validateAndSubmit, navigateBackSafely]);

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.safeArea}>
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
              <ArrowLeft size={20} color={COLORS.textPrimary} />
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
          <View style={styles.introBlock}>
            <AppText variant="title" weight="bold">
              Add subscription
            </AppText>
            <AppText variant="bodySmall" color={COLORS.textSecondary}>
              Track your recurring subscription expenses in INR (₹).
            </AppText>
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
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
