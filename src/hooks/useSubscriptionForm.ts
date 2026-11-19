import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getNotificationSettings } from '../db/notificationJobs';
import {
  BillingCycle,
  BillingUnit,
  CreateSubscriptionInput,
  Subscription,
  SubscriptionCategory,
  SubscriptionFormErrors,
  SubscriptionFormField,
  SubscriptionFormValues,
} from '../types';
import {
  advanceRenewalCalendarDate,
  daysToReminderPreference,
  getTodayCalendarDateString,
  hasUnsavedFormChanges,
  intervalAndUnitToBillingCycle,
  minorUnitsToFormAmountString,
  reminderPreferenceToDays,
  validateSubscriptionFormState,
} from '../utils';

export function buildInitialFormValues(
  initialSubscription?: Subscription | null,
  todayDateStr: string = getTodayCalendarDateString()
): SubscriptionFormValues {
  if (!initialSubscription) {
    const defaultRenewalDate = advanceRenewalCalendarDate(todayDateStr, 1, 'month');
    return {
      name: '',
      amount: '',
      billingCycle: 'monthly',
      customInterval: '2',
      customUnit: 'month',
      nextRenewalDate: defaultRenewalDate,
      category: 'entertainment',
      reminderDays: 3,
      reminderPreference: '3_days',
      cancellationNotes: '',
      cancellationUrl: '',
    };
  }

  const amountMinor =
    initialSubscription.amount_minor ??
    initialSubscription.amountMinor ??
    Math.round((initialSubscription.amount ?? 0) * 100);
  const billingInterval =
    initialSubscription.billing_interval ?? initialSubscription.billingInterval ?? 1;
  const billingUnit =
    initialSubscription.billing_unit ?? initialSubscription.billingUnit ?? 'month';
  const billingCycle = intervalAndUnitToBillingCycle(billingInterval, billingUnit);
  const reminderDays =
    initialSubscription.reminder_days ?? initialSubscription.reminderDays ?? 3;

  return {
    name: initialSubscription.name,
    amount: minorUnitsToFormAmountString(amountMinor),
    billingCycle,
    customInterval: String(billingInterval),
    customUnit: billingUnit,
    nextRenewalDate:
      initialSubscription.next_renewal_date ?? initialSubscription.nextRenewalDate,
    category: initialSubscription.category,
    reminderDays,
    reminderPreference: daysToReminderPreference(reminderDays),
    cancellationNotes:
      initialSubscription.cancellation_notes ??
      initialSubscription.cancellationNotes ??
      '',
    cancellationUrl:
      initialSubscription.cancellation_url ??
      initialSubscription.cancellationUrl ??
      '',
  };
}

export interface UseSubscriptionFormOptions {
  mode?: 'create' | 'edit';
  initialSubscription?: Subscription | null;
  onSave?: (payload: CreateSubscriptionInput) => Promise<void>;
}

export function useSubscriptionForm(
  initialSubscriptionOrOptions?: Subscription | UseSubscriptionFormOptions | null
) {
  const options: UseSubscriptionFormOptions = useMemo(() => {
    if (!initialSubscriptionOrOptions) {
      return { mode: 'create', initialSubscription: null };
    }
    if ('id' in initialSubscriptionOrOptions && 'name' in initialSubscriptionOrOptions) {
      return { mode: 'edit', initialSubscription: initialSubscriptionOrOptions };
    }
    return initialSubscriptionOrOptions;
  }, [initialSubscriptionOrOptions]);

  const mode = options.mode ?? (options.initialSubscription ? 'edit' : 'create');
  const initialSubscription = options.initialSubscription ?? null;

  const todayDateStr = useMemo(() => getTodayCalendarDateString(), []);

  const initialValues = useMemo(
    () => buildInitialFormValues(initialSubscription, todayDateStr),
    [initialSubscription, todayDateStr]
  );

  const [values, setValues] = useState<SubscriptionFormValues>(initialValues);
  const [errors, setErrors] = useState<SubscriptionFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(false);

  const isSubmittingRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Sync form state if initialSubscription loads asynchronously in edit mode
  const prevSubIdRef = useRef<string | undefined>(initialSubscription?.id);
  const reminderTouchedRef = useRef<boolean>(false);

  useEffect(() => {
    if (initialSubscription && initialSubscription.id !== prevSubIdRef.current) {
      prevSubIdRef.current = initialSubscription.id;
      const nextInit = buildInitialFormValues(initialSubscription, todayDateStr);
      setValues(nextInit);
      setErrors({});
      setSubmitError(null);
    }
  }, [initialSubscription, todayDateStr]);

  // Load persisted global default reminder timing for new subscriptions
  useEffect(() => {
    if (mode !== 'create' || initialSubscription) {
      return;
    }
    let active = true;
    void (async () => {
      try {
        const settings = await getNotificationSettings();
        if (active && isMountedRef.current && !reminderTouchedRef.current) {
          setValues((prev) => ({
            ...prev,
            reminderDays: settings.defaultReminderDays,
            reminderPreference: daysToReminderPreference(
              settings.defaultReminderDays
            ),
          }));
        }
      } catch {
        // Keep fallback 3 days
      }
    })();
    return () => {
      active = false;
    };
  }, [mode, initialSubscription]);

  const updateField = useCallback(
    <K extends keyof SubscriptionFormValues>(
      field: K,
      value: SubscriptionFormValues[K]
    ) => {
      setValues((prev) => ({ ...prev, [field]: value }));
      setSubmitError(null);
      setErrors((prev) => {
        const errorKey = field as SubscriptionFormField;
        if (!prev[errorKey]) {
          return prev;
        }
        const next = { ...prev };
        delete next[errorKey];
        return next;
      });
    },
    []
  );

  const setBillingCycle = useCallback((cycle: BillingCycle) => {
    setValues((prev) => ({ ...prev, billingCycle: cycle }));
    setSubmitError(null);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.billingCycle;
      delete next.customInterval;
      return next;
    });
  }, []);

  const setCustomInterval = useCallback(
    (interval: string) => updateField('customInterval', interval),
    [updateField]
  );

  const setCustomUnit = useCallback(
    (unit: BillingUnit) => updateField('customUnit', unit),
    [updateField]
  );

  const setCategory = useCallback(
    (category: SubscriptionCategory) => updateField('category', category),
    [updateField]
  );

  const setReminderDays = useCallback((days: number) => {
    reminderTouchedRef.current = true;
    setValues((prev) => ({
      ...prev,
      reminderDays: days,
      reminderPreference: daysToReminderPreference(days),
    }));
    setSubmitError(null);
    setErrors((prev) => {
      if (!prev.reminderDays) {
        return prev;
      }
      const next = { ...prev };
      delete next.reminderDays;
      return next;
    });
  }, []);

  const setReminderPreference = useCallback(
    (pref: SubscriptionFormValues['reminderPreference']) => {
      const days = reminderPreferenceToDays(pref);
      setReminderDays(days);
    },
    [setReminderDays]
  );

  const validateFieldOnBlur = useCallback(
    (field: SubscriptionFormField) => {
      const validation = validateSubscriptionFormState(values, {
        mode,
        originalRenewalDate: initialValues.nextRenewalDate,
        todayDateStr,
      });
      const fieldError = validation.errors[field];
      setErrors((prev) => {
        if (fieldError) {
          return { ...prev, [field]: fieldError };
        }
        if (!prev[field]) {
          return prev;
        }
        const next = { ...prev };
        delete next[field];
        return next;
      });
    },
    [values, mode, initialValues.nextRenewalDate, todayDateStr]
  );

  const liveValidation = useMemo(
    () =>
      validateSubscriptionFormState(values, {
        mode,
        originalRenewalDate: initialValues.nextRenewalDate,
        todayDateStr,
      }),
    [values, mode, initialValues.nextRenewalDate, todayDateStr]
  );

  const hasUnsavedChanges = useMemo(
    () => !isSaved && hasUnsavedFormChanges(initialValues, values),
    [isSaved, initialValues, values]
  );

  const validateAndSubmit = useCallback(async (): Promise<boolean> => {
    if (isSubmittingRef.current) {
      return false;
    }

    const validation = validateSubscriptionFormState(values, {
      mode,
      originalRenewalDate: initialValues.nextRenewalDate,
      todayDateStr,
    });

    setErrors(validation.errors);
    if (!validation.isValid || !validation.normalizedPayload) {
      return false;
    }

    if (!options.onSave) {
      setIsSaved(true);
      return true;
    }

    isSubmittingRef.current = true;
    if (isMountedRef.current) {
      setIsSubmitting(true);
      setSubmitError(null);
    }

    try {
      await options.onSave(validation.normalizedPayload);
      if (isMountedRef.current) {
        setIsSaved(true);
      }
      return true;
    } catch (err) {
      if (isMountedRef.current) {
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'Unable to save subscription. Please check your entries and try again.'
        );
      }
      return false;
    } finally {
      isSubmittingRef.current = false;
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }, [values, mode, initialValues.nextRenewalDate, todayDateStr, options]);

  const applyPatch = useCallback(
    (patch: Partial<SubscriptionFormValues>) => {
      setValues((prev) => ({
        ...prev,
        ...patch,
      }));
      setErrors((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(patch) as Array<keyof SubscriptionFormValues>) {
          if (key in next) {
            delete next[key as SubscriptionFormField];
          }
        }
        return next;
      });
      setSubmitError(null);
    },
    []
  );

  return {
    values,
    errors,
    submitError,
    isSubmitting,
    isSaved,
    isFormValid: liveValidation.isValid,
    hasUnsavedChanges,
    phaseNoticeVisible: false,
    updateField,
    applyPatch,
    setBillingCycle,
    setCustomInterval,
    setCustomUnit,
    setCategory,
    setReminderDays,
    setReminderPreference,
    validateFieldOnBlur,
    validateAndSubmit,
  };
}
