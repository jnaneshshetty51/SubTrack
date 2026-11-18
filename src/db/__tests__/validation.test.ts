import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isValidBillingInterval,
  isValidBillingUnit,
  isValidCalendarDate,
  isValidCurrencyCode,
  isValidMinorAmount,
  isValidOptionalUrl,
  isValidReminderDays,
  isValidSubscriptionCategory,
  isValidSubscriptionStatus,
  majorAmountToMinorUnits,
  SubscriptionValidationError,
  validateCreateSubscriptionInput,
  validateUpdateSubscriptionInput,
} from '../../utils/validation';

describe('SubTrack Phase 2 — Pure Input Validation Tests', () => {
  describe('Calendar Date Validation (isValidCalendarDate)', () => {
    it('accepts valid YYYY-MM-DD dates including leap years', () => {
      assert.equal(isValidCalendarDate('2026-12-01'), true);
      assert.equal(isValidCalendarDate('2024-02-29'), true);
      assert.equal(isValidCalendarDate('2026-01-31'), true);
    });

    it('rejects impossible calendar dates such as February 30 and non-leap February 29', () => {
      assert.equal(isValidCalendarDate('2026-02-30'), false);
      assert.equal(isValidCalendarDate('2026-02-29'), false);
      assert.equal(isValidCalendarDate('2026-04-31'), false);
      assert.equal(isValidCalendarDate('2026-13-01'), false);
      assert.equal(isValidCalendarDate('2026-00-10'), false);
      assert.equal(isValidCalendarDate('2026-06-00'), false);
      assert.equal(isValidCalendarDate('01-12-2026'), false);
      assert.equal(isValidCalendarDate('not-a-date'), false);
    });
  });

  describe('Monetary Validation & Minor Unit Conversion', () => {
    it('converts valid INR major amounts to integer paise without floating-point drift', () => {
      assert.equal(majorAmountToMinorUnits(649), 64900);
      assert.equal(majorAmountToMinorUnits('649.00'), 64900);
      assert.equal(majorAmountToMinorUnits('199.50'), 19950);
      assert.equal(majorAmountToMinorUnits(19.99), 1999);
    });

    it('rejects zero, negative, NaN, Infinity, and >2 decimal place monetary values without silent rounding', () => {
      assert.throws(() => majorAmountToMinorUnits(0), SubscriptionValidationError);
      assert.throws(() => majorAmountToMinorUnits(-100), SubscriptionValidationError);
      assert.throws(() => majorAmountToMinorUnits(Number.NaN), SubscriptionValidationError);
      assert.throws(
        () => majorAmountToMinorUnits(Number.POSITIVE_INFINITY),
        SubscriptionValidationError
      );
      assert.throws(() => majorAmountToMinorUnits(649.123), SubscriptionValidationError);
      assert.throws(() => majorAmountToMinorUnits('649.999'), SubscriptionValidationError);
      assert.throws(() => majorAmountToMinorUnits('abc'), SubscriptionValidationError);
    });

    it('validates minor unit integers directly', () => {
      assert.equal(isValidMinorAmount(64900), true);
      assert.equal(isValidMinorAmount(0), false);
      assert.equal(isValidMinorAmount(-500), false);
      assert.equal(isValidMinorAmount(649.5), false);
      assert.equal(isValidMinorAmount(Number.NaN), false);
    });
  });

  describe('Field Validators', () => {
    it('validates supported currency codes, billing intervals, units, categories, statuses, reminder days, and URLs', () => {
      assert.equal(isValidCurrencyCode('INR'), true);
      assert.equal(isValidCurrencyCode('USD'), false);

      assert.equal(isValidBillingInterval(1), true);
      assert.equal(isValidBillingInterval(0), false);
      assert.equal(isValidBillingInterval(-1), false);
      assert.equal(isValidBillingInterval(1.5), false);

      assert.equal(isValidBillingUnit('month'), true);
      assert.equal(isValidBillingUnit('week'), true);
      assert.equal(isValidBillingUnit('year'), true);
      assert.equal(isValidBillingUnit('decade'), false);

      assert.equal(isValidSubscriptionCategory('entertainment'), true);
      assert.equal(isValidSubscriptionCategory('cloud_storage'), true);
      assert.equal(isValidSubscriptionCategory('invalid_cat'), false);

      assert.equal(isValidSubscriptionStatus('active'), true);
      assert.equal(isValidSubscriptionStatus('paused'), true);
      assert.equal(isValidSubscriptionStatus('archived'), true);
      assert.equal(isValidSubscriptionStatus('deleted'), false);

      assert.equal(isValidReminderDays(0), true);
      assert.equal(isValidReminderDays(7), true);
      assert.equal(isValidReminderDays(-1), false);
      assert.equal(isValidReminderDays(2.5), false);

      assert.equal(isValidOptionalUrl(undefined), true);
      assert.equal(isValidOptionalUrl(null), true);
      assert.equal(isValidOptionalUrl(''), true);
      assert.equal(isValidOptionalUrl('https://www.netflix.com/cancelplan'), true);
      assert.equal(isValidOptionalUrl('ftp://invalid.com'), false);
      assert.equal(isValidOptionalUrl('not a url'), false);
    });
  });

  describe('Create & Update Payload Validation', () => {
    it('validates a complete CreateSubscriptionInput payload', () => {
      const validated = validateCreateSubscriptionInput({
        name: '  Netflix Standard  ',
        amountMinor: 64900,
        currency: 'INR',
        category: 'entertainment',
        billingInterval: 1,
        billingUnit: 'month',
        nextRenewalDate: '2026-12-15',
        status: 'active',
        reminderDays: 3,
        cancellationNotes: '  Cancel from account page  ',
        cancellationUrl: 'https://www.netflix.com/youraccount',
      });

      assert.equal(validated.name, 'Netflix Standard');
      assert.equal(validated.amount_minor, 64900);
      assert.equal(validated.cancellation_notes, 'Cancel from account page');
      assert.equal(validated.cancellation_url, 'https://www.netflix.com/youraccount');
    });

    it('distinguishes omitted optional fields from explicitly cleared nullable fields in UpdateSubscriptionInput', () => {
      const omitted = validateUpdateSubscriptionInput({
        amountMinor: 79900,
      });
      assert.equal(omitted.hasCancellationNotes, false);
      assert.equal(omitted.hasCancellationUrl, false);

      const clearedWithNull = validateUpdateSubscriptionInput({
        cancellationNotes: null,
        cancellationUrl: null,
      });
      assert.equal(clearedWithNull.hasCancellationNotes, true);
      assert.equal(clearedWithNull.cancellation_notes, null);
      assert.equal(clearedWithNull.hasCancellationUrl, true);
      assert.equal(clearedWithNull.cancellation_url, null);

      const clearedWithEmptyString = validateUpdateSubscriptionInput({
        cancellationNotes: '   ',
        cancellationUrl: '',
      });
      assert.equal(clearedWithEmptyString.hasCancellationNotes, true);
      assert.equal(clearedWithEmptyString.cancellation_notes, null);
      assert.equal(clearedWithEmptyString.hasCancellationUrl, true);
      assert.equal(clearedWithEmptyString.cancellation_url, null);
    });
  });
});
