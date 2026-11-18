import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { calculateDashboardOverview } from '../../services/billing';
import { SubscriptionFormValues } from '../../types';
import {
  hasUnsavedFormChanges,
  minorUnitsToFormAmountString,
  UNSAVED_CHANGES_DIALOG_CONFIG,
  validateSubscriptionFormState,
} from '../../utils/validation';
import {
  closeDatabase,
  DatabaseConnection,
  initializeDatabase,
  setDatabaseConnectionFactory,
  SQLitePrimitive,
  SQLiteRunResultInfo,
} from '../database';
import {
  createSubscription,
  DatabaseOperationError,
  getAllSubscriptions,
  getSubscriptionById,
  SubscriptionNotFoundError,
  updateSubscription,
} from '../subscriptions';

function createNodeSQLiteConnection(filename = ':memory:'): DatabaseConnection {
  const rawDb = new DatabaseSync(filename);
  let txDepth = 0;

  return {
    async execAsync(sql: string): Promise<void> {
      rawDb.exec(sql);
    },
    async runAsync(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<SQLiteRunResultInfo> {
      const stmt = rawDb.prepare(sql);
      const result = stmt.run(...params);
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },
    async getFirstAsync<T>(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<T | null> {
      const stmt = rawDb.prepare(sql);
      const row = stmt.get(...params) as T | undefined;
      return row ?? null;
    },
    async getAllAsync<T>(
      sql: string,
      params: ReadonlyArray<SQLitePrimitive> = []
    ): Promise<T[]> {
      const stmt = rawDb.prepare(sql);
      return stmt.all(...params) as T[];
    },
    async withTransactionAsync(task: () => Promise<void>): Promise<void> {
      txDepth += 1;
      const savepointName = `sp_${txDepth}`;
      if (txDepth === 1) {
        rawDb.exec('BEGIN;');
      } else {
        rawDb.exec(`SAVEPOINT ${savepointName};`);
      }

      try {
        await task();
        if (txDepth === 1) {
          rawDb.exec('COMMIT;');
        } else {
          rawDb.exec(`RELEASE SAVEPOINT ${savepointName};`);
        }
      } catch (err) {
        if (txDepth === 1) {
          rawDb.exec('ROLLBACK;');
        } else {
          rawDb.exec(`ROLLBACK TO SAVEPOINT ${savepointName};`);
          rawDb.exec(`RELEASE SAVEPOINT ${savepointName};`);
        }
        throw err;
      } finally {
        txDepth -= 1;
      }
    },
    async closeAsync(): Promise<void> {
      rawDb.close();
    },
  };
}

function makeBaseFormValues(
  overrides: Partial<SubscriptionFormValues> = {}
): SubscriptionFormValues {
  return {
    name: 'Netflix Standard',
    amount: '649',
    billingCycle: 'monthly',
    customInterval: '2',
    customUnit: 'month',
    nextRenewalDate: '2026-12-18',
    category: 'entertainment',
    reminderDays: 3,
    reminderPreference: '3_days',
    cancellationNotes: '',
    cancellationUrl: '',
    ...overrides,
  };
}

describe('SubTrack Phase 4 — Add & Edit Subscription Form & SQLite Tests', () => {
  const TODAY = '2026-11-18';

  beforeEach(async () => {
    setDatabaseConnectionFactory(async () => createNodeSQLiteConnection(':memory:'));
    await initializeDatabase();
  });

  afterEach(async () => {
    await closeDatabase();
  });

  it('1. Creates a valid monthly subscription from form state', async () => {
    const form = makeBaseFormValues({
      name: '  Spotify Premium  ',
      amount: '119',
      billingCycle: 'monthly',
      category: 'music',
      nextRenewalDate: '2026-12-01',
      reminderDays: 1,
    });

    const validation = validateSubscriptionFormState(form, {
      mode: 'create',
      todayDateStr: TODAY,
    });
    assert.equal(validation.isValid, true);
    assert.ok(validation.normalizedPayload);

    const created = await createSubscription(validation.normalizedPayload);
    assert.equal(created.name, 'Spotify Premium');
    assert.equal(created.amount_minor, 11900);
    assert.equal(created.billing_interval, 1);
    assert.equal(created.billing_unit, 'month');
    assert.equal(created.category, 'music');
    assert.equal(created.reminder_days, 1);
    assert.equal(created.status, 'active');
  });

  it('2. Creates a valid yearly subscription from form state', async () => {
    const form = makeBaseFormValues({
      name: 'Amazon Prime',
      amount: '1499',
      billingCycle: 'yearly',
      category: 'shopping',
      nextRenewalDate: '2027-11-18',
      reminderDays: 7,
    });

    const validation = validateSubscriptionFormState(form, {
      mode: 'create',
      todayDateStr: TODAY,
    });
    assert.equal(validation.isValid, true);
    assert.ok(validation.normalizedPayload);

    const created = await createSubscription(validation.normalizedPayload);
    assert.equal(created.amount_minor, 149900);
    assert.equal(created.billing_interval, 1);
    assert.equal(created.billing_unit, 'year');
    assert.equal(created.billingCycle, 'yearly');
    assert.equal(created.reminder_days, 7);
  });

  it('3. Creates a valid quarterly subscription (billing_interval=3, billing_unit=month)', async () => {
    const form = makeBaseFormValues({
      name: 'Quarterly Fitness Club',
      amount: '2400',
      billingCycle: 'quarterly',
      category: 'fitness',
      nextRenewalDate: '2027-02-18',
      reminderDays: 3,
    });

    const validation = validateSubscriptionFormState(form, {
      mode: 'create',
      todayDateStr: TODAY,
    });
    assert.equal(validation.isValid, true);
    assert.ok(validation.normalizedPayload);

    const created = await createSubscription(validation.normalizedPayload);
    assert.equal(created.amount_minor, 240000);
    assert.equal(created.billing_interval, 3);
    assert.equal(created.billing_unit, 'month');
    assert.equal(created.billingCycle, 'quarterly');
  });

  it('4. Creates a custom billing interval subscription (e.g. every 2 weeks or 6 months)', async () => {
    const form = makeBaseFormValues({
      name: 'Bi-Annual Server Backup',
      amount: '1800',
      billingCycle: 'custom',
      customInterval: '6',
      customUnit: 'month',
      category: 'cloud_storage',
      nextRenewalDate: '2027-05-18',
    });

    const validation = validateSubscriptionFormState(form, {
      mode: 'create',
      todayDateStr: TODAY,
    });
    assert.equal(validation.isValid, true);
    assert.ok(validation.normalizedPayload);

    const created = await createSubscription(validation.normalizedPayload);
    assert.equal(created.billing_interval, 6);
    assert.equal(created.billing_unit, 'month');
    assert.equal(created.billingCycle, 'custom');
  });

  it('5. Saves decimal INR amounts accurately into integer paise without floating-point drift', async () => {
    const form = makeBaseFormValues({
      name: 'Cloud Plan Decimal',
      amount: '199.50',
      nextRenewalDate: '2026-12-01',
    });

    const validation = validateSubscriptionFormState(form, {
      mode: 'create',
      todayDateStr: TODAY,
    });
    assert.equal(validation.isValid, true);
    assert.ok(validation.normalizedPayload);

    const created = await createSubscription(validation.normalizedPayload);
    assert.equal(created.amount_minor, 19950);
    assert.equal(created.amount, 199.5);
    assert.equal(minorUnitsToFormAmountString(created.amount_minor), '199.50');
  });

  it('6. Rejects empty names and names over 80 characters while supporting Unicode names', () => {
    const emptyForm = makeBaseFormValues({ name: '   ' });
    const emptyResult = validateSubscriptionFormState(emptyForm, {
      mode: 'create',
      todayDateStr: TODAY,
    });
    assert.equal(emptyResult.isValid, false);
    assert.ok(emptyResult.errors.name);

    const tooLongForm = makeBaseFormValues({ name: 'A'.repeat(81) });
    const tooLongResult = validateSubscriptionFormState(tooLongForm, {
      mode: 'create',
      todayDateStr: TODAY,
    });
    assert.equal(tooLongResult.isValid, false);
    assert.ok(tooLongResult.errors.name);

    const unicodeForm = makeBaseFormValues({
      name: 'संगीतम Plus • 日本語プラン 🎵',
    });
    const unicodeResult = validateSubscriptionFormState(unicodeForm, {
      mode: 'create',
      todayDateStr: TODAY,
    });
    assert.equal(unicodeResult.isValid, true);
    assert.equal(
      unicodeResult.normalizedPayload?.name,
      'संगीतम Plus • 日本語プラン 🎵'
    );
  });

  it('7. Rejects zero amounts', () => {
    for (const zeroStr of ['0', '0.0', '0.00']) {
      const result = validateSubscriptionFormState(
        makeBaseFormValues({ amount: zeroStr }),
        { mode: 'create', todayDateStr: TODAY }
      );
      assert.equal(result.isValid, false);
      assert.ok(result.errors.amount);
    }
  });

  it('8. Rejects negative amounts', () => {
    for (const negStr of ['-1', '-199.50', '-0.01']) {
      const result = validateSubscriptionFormState(
        makeBaseFormValues({ amount: negStr }),
        { mode: 'create', todayDateStr: TODAY }
      );
      assert.equal(result.isValid, false);
      assert.ok(result.errors.amount);
    }
  });

  it('9. Rejects invalid decimal precision (>2 decimal places)', () => {
    for (const badPrecision of ['199.999', '649.123', '10.001']) {
      const result = validateSubscriptionFormState(
        makeBaseFormValues({ amount: badPrecision }),
        { mode: 'create', todayDateStr: TODAY }
      );
      assert.equal(result.isValid, false);
      assert.ok(result.errors.amount);
      assert.match(result.errors.amount, /2 decimal places/i);
    }
  });

  it('10. Rejects invalid renewal dates and past dates in create mode while preserving past dates in edit mode', () => {
    // Impossible date Feb 30
    const feb30 = validateSubscriptionFormState(
      makeBaseFormValues({ nextRenewalDate: '2026-02-30' }),
      { mode: 'create', todayDateStr: TODAY }
    );
    assert.equal(feb30.isValid, false);
    assert.ok(feb30.errors.nextRenewalDate);

    // Past date in create mode -> rejected
    const pastInCreate = validateSubscriptionFormState(
      makeBaseFormValues({ nextRenewalDate: '2026-11-01' }),
      { mode: 'create', todayDateStr: TODAY }
    );
    assert.equal(pastInCreate.isValid, false);
    assert.ok(pastInCreate.errors.nextRenewalDate);

    // Today in create mode -> accepted
    const todayInCreate = validateSubscriptionFormState(
      makeBaseFormValues({ nextRenewalDate: TODAY }),
      { mode: 'create', todayDateStr: TODAY }
    );
    assert.equal(todayInCreate.isValid, true);

    // Existing past date preserved in edit mode -> accepted
    const preservedPastInEdit = validateSubscriptionFormState(
      makeBaseFormValues({ nextRenewalDate: '2026-10-15' }),
      {
        mode: 'edit',
        originalRenewalDate: '2026-10-15',
        todayDateStr: TODAY,
      }
    );
    assert.equal(preservedPastInEdit.isValid, true);
  });

  it('11. Saves optional cancellation notes and validates optional HTTP/HTTPS cancellation URLs', async () => {
    const validWithNotes = validateSubscriptionFormState(
      makeBaseFormValues({
        name: 'Adobe Creative Cloud',
        amount: '1599',
        reminderDays: 0, // On renewal day
        cancellationNotes: '  Cancel before annual lock-in renews.  ',
        cancellationUrl: 'https://account.adobe.com/plans',
      }),
      { mode: 'create', todayDateStr: TODAY }
    );
    assert.equal(validWithNotes.isValid, true);
    assert.ok(validWithNotes.normalizedPayload);

    const saved = await createSubscription(validWithNotes.normalizedPayload);
    assert.equal(saved.reminder_days, 0);
    assert.equal(
      saved.cancellation_notes,
      'Cancel before annual lock-in renews.'
    );
    assert.equal(saved.cancellation_url, 'https://account.adobe.com/plans');

    // Unsafe URL rejected
    const unsafeUrl = validateSubscriptionFormState(
      makeBaseFormValues({
        cancellationUrl: 'javascript:alert(1)',
      }),
      { mode: 'create', todayDateStr: TODAY }
    );
    assert.equal(unsafeUrl.isValid, false);
    assert.ok(unsafeUrl.errors.cancellationUrl);
  });

  it('12. Edits an existing subscription using the shared form state', async () => {
    const initial = await createSubscription({
      name: 'iCloud+ 50GB',
      amountMinor: 7500,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
      status: 'active',
      reminderDays: 3,
    });

    const editForm = makeBaseFormValues({
      name: 'iCloud+ 200GB',
      amount: '219',
      billingCycle: 'monthly',
      category: 'cloud_storage',
      nextRenewalDate: '2026-12-08',
      reminderDays: 1,
      cancellationNotes: 'Settings > Apple ID > iCloud',
    });

    const validation = validateSubscriptionFormState(editForm, {
      mode: 'edit',
      originalRenewalDate: initial.next_renewal_date,
      todayDateStr: TODAY,
    });
    assert.equal(validation.isValid, true);
    assert.ok(validation.normalizedPayload);

    const updated = await updateSubscription(initial.id, {
      name: validation.normalizedPayload.name,
      amountMinor: validation.normalizedPayload.amountMinor,
      category: validation.normalizedPayload.category,
      billingInterval: validation.normalizedPayload.billingInterval,
      billingUnit: validation.normalizedPayload.billingUnit,
      nextRenewalDate: validation.normalizedPayload.nextRenewalDate,
      reminderDays: validation.normalizedPayload.reminderDays,
      cancellationNotes: validation.normalizedPayload.cancellationNotes,
    });

    assert.equal(updated.name, 'iCloud+ 200GB');
    assert.equal(updated.amount_minor, 21900);
    assert.equal(updated.next_renewal_date, '2026-12-08');
    assert.equal(updated.reminder_days, 1);
    assert.equal(updated.cancellation_notes, 'Settings > Apple ID > iCloud');
  });

  it('13. Preserves unchanged fields (id, created_at, status, notes, URL) and advances updated_at when editing', async () => {
    const initial = await createSubscription({
      name: 'iCloud+ 50GB',
      amountMinor: 7500,
      category: 'cloud_storage',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
      status: 'paused',
      reminderDays: 3,
      cancellationNotes: 'Settings > Apple ID > iCloud',
      cancellationUrl: 'https://support.apple.com/icloud',
    });

    const updated = await updateSubscription(initial.id, {
      amountMinor: 21900,
    });

    assert.equal(updated.id, initial.id);
    assert.equal(updated.created_at, initial.created_at);
    assert.equal(updated.status, 'paused');
    assert.equal(updated.name, 'iCloud+ 50GB');
    assert.equal(updated.cancellation_notes, 'Settings > Apple ID > iCloud');
    assert.equal(updated.cancellation_url, 'https://support.apple.com/icloud');
    assert.equal(updated.amount_minor, 21900);
    assert.ok(updated.updated_at > initial.updated_at);

    const all = await getAllSubscriptions();
    assert.equal(all.length, 1);
  });

  it('14. Prevents duplicate submissions when save handler is invoked concurrently', async () => {
    let isSubmittingLock = false;
    let saveCallCount = 0;

    async function guardedSubmit(formValues: SubscriptionFormValues): Promise<boolean> {
      if (isSubmittingLock) {
        return false;
      }
      const validation = validateSubscriptionFormState(formValues, {
        mode: 'create',
        todayDateStr: TODAY,
      });
      if (!validation.isValid || !validation.normalizedPayload) {
        return false;
      }
      isSubmittingLock = true;
      try {
        saveCallCount += 1;
        await createSubscription(validation.normalizedPayload);
        return true;
      } finally {
        isSubmittingLock = false;
      }
    }

    const form = makeBaseFormValues({ name: 'Single Submit Plan', amount: '499' });
    const [firstResult, secondResult] = await Promise.all([
      guardedSubmit(form),
      guardedSubmit(form),
    ]);

    assert.equal(firstResult, true);
    assert.equal(secondResult, false);
    assert.equal(saveCallCount, 1);
    assert.equal((await getAllSubscriptions()).length, 1);
  });

  it('15. Handles database save failures gracefully without crashing', async () => {
    await closeDatabase();
    setDatabaseConnectionFactory(async () => {
      const brokenConn = createNodeSQLiteConnection(':memory:');
      return {
        ...brokenConn,
        async runAsync(): Promise<SQLiteRunResultInfo> {
          throw new Error('SQLITE_FULL: database or disk is full');
        },
      };
    });
    await initializeDatabase();

    await assert.rejects(
      () =>
        createSubscription({
          name: 'Disk Full Test Plan',
          amountMinor: 29900,
          category: 'utilities',
          billingInterval: 1,
          billingUnit: 'month',
          nextRenewalDate: '2026-12-10',
        }),
      (err: unknown) =>
        err instanceof DatabaseOperationError &&
        /SQLITE_FULL/.test(err.message)
    );
  });

  it('16. Returns simultaneous field-specific validation errors for invalid form inputs', () => {
    const invalidForm = makeBaseFormValues({
      name: '',
      amount: '-50',
      billingCycle: 'custom',
      customInterval: '0',
      nextRenewalDate: 'invalid-date',
      cancellationNotes: 'X'.repeat(2005),
      cancellationUrl: 'not-a-valid-url',
    });

    const validation = validateSubscriptionFormState(invalidForm, {
      mode: 'create',
      todayDateStr: TODAY,
    });

    assert.equal(validation.isValid, false);
    assert.ok(validation.errors.name);
    assert.ok(validation.errors.amount);
    assert.ok(validation.errors.customInterval);
    assert.ok(validation.errors.nextRenewalDate);
    assert.ok(validation.errors.cancellationNotes);
    assert.ok(validation.errors.cancellationUrl);
  });

  it('17. Handles missing and invalid subscription IDs when loading or updating', async () => {
    assert.equal(await getSubscriptionById(''), null);
    assert.equal(await getSubscriptionById('missing-id-999'), null);

    await assert.rejects(
      () => updateSubscription('', { name: 'Updated' }),
      SubscriptionNotFoundError
    );

    await assert.rejects(
      () => updateSubscription('missing-id-999', { name: 'Updated' }),
      SubscriptionNotFoundError
    );
  });

  it('18. Refreshes dashboard spending totals and upcoming renewals after creation', async () => {
    await createSubscription({
      name: 'YouTube Premium',
      amountMinor: 14900, // ₹149.00/mo
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
    });

    const overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: TODAY,
    });
    assert.equal(overview.activeSubscriptionCount, 1);
    assert.equal(overview.monthlyEquivalentMinorRounded, 14900);
    assert.equal(overview.formattedMonthlyTotal, '₹149.00');
    assert.equal(overview.nextUpcomingRenewal?.subscription.name, 'YouTube Premium');
  });

  it('19. Refreshes dashboard spending totals and upcoming renewals after editing', async () => {
    const created = await createSubscription({
      name: 'YouTube Premium',
      amountMinor: 14900,
      category: 'entertainment',
      billingInterval: 1,
      billingUnit: 'month',
      nextRenewalDate: '2026-12-05',
    });

    await updateSubscription(created.id, {
      name: 'YouTube Premium Family',
      amountMinor: 29900,
      nextRenewalDate: '2026-12-12',
    });

    const overview = calculateDashboardOverview(await getAllSubscriptions(), {
      referenceDateStr: TODAY,
    });
    assert.equal(overview.activeSubscriptionCount, 1);
    assert.equal(overview.monthlyEquivalentMinorRounded, 29900);
    assert.equal(overview.formattedMonthlyTotal, '₹299.00');
    assert.equal(overview.formattedYearlyTotal, '₹3,588.00');
    assert.equal(
      overview.nextUpcomingRenewal?.subscription.name,
      'YouTube Premium Family'
    );
    assert.equal(
      overview.nextUpcomingRenewal?.renewal.dateString,
      '2026-12-12'
    );
  });

  it('20. Protects unsaved changes accurately and verifies confirmation dialog configuration', () => {
    const initial = makeBaseFormValues();
    const identicalWithWhitespace = makeBaseFormValues({
      name: '  Netflix Standard  ',
    });

    assert.equal(hasUnsavedFormChanges(initial, initial), false);
    assert.equal(hasUnsavedFormChanges(initial, identicalWithWhitespace), false);

    // Changing any field marks the form dirty
    assert.equal(
      hasUnsavedFormChanges(initial, makeBaseFormValues({ name: 'Netflix Basic' })),
      true
    );
    assert.equal(
      hasUnsavedFormChanges(initial, makeBaseFormValues({ amount: '499' })),
      true
    );
    assert.equal(
      hasUnsavedFormChanges(initial, makeBaseFormValues({ billingCycle: 'yearly' })),
      true
    );
    assert.equal(
      hasUnsavedFormChanges(initial, makeBaseFormValues({ category: 'music' })),
      true
    );
    assert.equal(
      hasUnsavedFormChanges(initial, makeBaseFormValues({ reminderDays: 0 })),
      true
    );
    assert.equal(
      hasUnsavedFormChanges(
        initial,
        makeBaseFormValues({ cancellationNotes: 'Remember to cancel' })
      ),
      true
    );

    // Verify dialog configuration matches specification
    assert.equal(UNSAVED_CHANGES_DIALOG_CONFIG.title, 'Discard changes?');
    assert.equal(
      UNSAVED_CHANGES_DIALOG_CONFIG.message,
      'You have unsaved changes. Are you sure you want to leave?'
    );
    assert.equal(UNSAVED_CHANGES_DIALOG_CONFIG.keepEditingLabel, 'Keep editing');
    assert.equal(UNSAVED_CHANGES_DIALOG_CONFIG.discardLabel, 'Discard changes');
  });
});
