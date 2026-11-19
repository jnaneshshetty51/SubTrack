import { Subscription, SubscriptionFormValues } from '../types';
import {
  isValidCalendarDate,
  isValidOptionalUrl,
  majorAmountToMinorUnits,
} from '../utils';

export * from './billing';
export * from './export';
export * from './import';
export * from './insights';
export * from './notificationPermissions';
export * from './notifications';
export * from './notificationScheduler';
export * from './receiptParser';
export * from './renewal';
export * from './subscriptionManagement';

export interface SubscriptionServiceContract {
  listSubscriptions: () => Promise<ReadonlyArray<Subscription>>;
  getSubscriptionById: (id: string) => Promise<Subscription | null>;
  validateForm: (values: SubscriptionFormValues) => {
    isValid: boolean;
    errors: Partial<Record<keyof SubscriptionFormValues, string>>;
  };
}

export function validateSubscriptionFormValues(values: SubscriptionFormValues): {
  isValid: boolean;
  errors: Partial<Record<keyof SubscriptionFormValues, string>>;
} {
  const errors: Partial<Record<keyof SubscriptionFormValues, string>> = {};

  if (!values.name.trim()) {
    errors.name = 'Enter a subscription name';
  }

  try {
    majorAmountToMinorUnits(values.amount);
  } catch (err) {
    errors.amount =
      err instanceof Error ? err.message : 'Enter a valid positive amount in INR (₹)';
  }

  if (!isValidCalendarDate(values.nextRenewalDate.trim())) {
    errors.nextRenewalDate = 'Enter a valid calendar date (YYYY-MM-DD)';
  }

  if (values.cancellationUrl && !isValidOptionalUrl(values.cancellationUrl)) {
    errors.cancellationUrl = 'Enter a valid http:// or https:// URL';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
