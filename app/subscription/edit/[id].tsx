import {
  Stack,
  useLocalSearchParams,
  usePreventRemove,
  useRouter,
} from 'expo-router';
import { AlertTriangle, ArrowLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppText,
  EmptyState,
  ScreenContainer,
  SubscriptionForm,
  useToast,
} from '../../../src/components';
import { LAYOUT, RADIUS, SPACING } from '../../../src/constants';
import {
  useSubscriptionForm,
  useSubscriptions,
  useTheme,
} from '../../../src/hooks';
import { CreateSubscriptionInput, Subscription } from '../../../src/types';
import { UNSAVED_CHANGES_DIALOG_CONFIG } from '../../../src/utils';

export default function EditSubscriptionScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const params = useLocalSearchParams<{ id?: string }>();
  const subscriptionId = typeof params.id === 'string' ? params.id.trim() : '';

  const { subscriptions, getById, update } = useSubscriptions();

  const [targetSubscription, setTargetSubscription] = useState<Subscription | null>(
    () => subscriptions.find((item) => item.id === subscriptionId) ?? null
  );
  const [fetchingRecord, setFetchingRecord] = useState<boolean>(
    () => Boolean(subscriptionId) && !targetSubscription
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const hasNavigatedAfterSaveRef = useRef<boolean>(false);

  useEffect(() => {
    let isMounted = true;

    async function loadRecord() {
      if (!subscriptionId) {
        if (isMounted) {
          setFetchingRecord(false);
          setTargetSubscription(null);
        }
        return;
      }

      setFetchingRecord(true);
      setLoadError(null);
      try {
        const record = await getById(subscriptionId);
        if (isMounted) {
          setTargetSubscription(record);
        }
      } catch (err) {
        if (isMounted) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Failed to load subscription details.'
          );
        }
      } finally {
        if (isMounted) {
          setFetchingRecord(false);
        }
      }
    }

    void loadRecord();

    return () => {
      isMounted = false;
    };
  }, [subscriptionId, getById]);

  const handleUpdateInDatabase = useCallback(
    async (payload: CreateSubscriptionInput) => {
      if (!subscriptionId) {
        throw new Error('Missing subscription ID');
      }
      await update(subscriptionId, {
        name: payload.name,
        amountMinor: payload.amountMinor,
        category: payload.category,
        billingInterval: payload.billingInterval,
        billingUnit: payload.billingUnit,
        nextRenewalDate: payload.nextRenewalDate,
        reminderDays: payload.reminderDays,
        cancellationNotes: payload.cancellationNotes ?? null,
        cancellationUrl: payload.cancellationUrl ?? null,
      });
    },
    [subscriptionId, update]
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
    mode: 'edit',
    initialSubscription: targetSubscription,
    onSave: handleUpdateInDatabase,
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
      showToast({ message: 'Subscription updated', type: 'success' });
      navigateBackSafely();
    }
  }, [validateAndSubmit, navigateBackSafely, showToast]);

  if (fetchingRecord) {
    return (
      <ScreenContainer scrollable={false}>
        <Stack.Screen options={{ title: 'Edit subscription' }} />
        <View style={styles.centeredBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText
            variant="bodySmall"
            color={colors.textSecondary}
            style={styles.loadingCaption}
          >
            Loading subscription details...
          </AppText>
        </View>
      </ScreenContainer>
    );
  }

  if (!subscriptionId || !targetSubscription || loadError) {
    return (
      <ScreenContainer scrollable={false}>
        <Stack.Screen options={{ title: 'Edit subscription' }} />
        <View style={styles.centeredBox}>
          <EmptyState
            icon={<AlertTriangle size={28} color={colors.danger} />}
            title="Subscription not found"
            description={
              loadError ??
              'This subscription could not be found in local storage. It may have been removed.'
            }
            actionLabel="Go back"
            onActionPress={navigateBackSafely}
          />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <Stack.Screen
        options={{
          title: 'Edit subscription',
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
        mode="edit"
        values={values}
        errors={errors}
        submitError={submitError}
        isSubmitting={isSubmitting}
        isFormValid={isFormValid}
        submitLabel="Save changes"
        headerContent={
          <View style={styles.introBlock}>
            <AppText variant="heading" weight="bold">
              Edit subscription
            </AppText>
            <AppText variant="bodySmall" color={colors.textSecondary}>
              Update billing details for {targetSubscription.name}.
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
  },
  headerBackButton: {
    width: LAYOUT.minTouchTarget,
    height: LAYOUT.minTouchTarget,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centeredBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingCaption: {
    marginTop: SPACING.sm,
  },
  introBlock: {
    marginBottom: SPACING.md,
  },
});
