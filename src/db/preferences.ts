import {
  isValidMinorAmount,
  SubscriptionValidationError,
} from '../utils/validation';
import { getDatabase } from './database';

export type StoredThemePreference = 'system' | 'light' | 'dark';

export interface AppPreferencesRow {
  id: number;
  theme_preference: StoredThemePreference;
  monthly_budget_minor: number | null;
  updated_at: string;
}

export interface AppPreferences {
  themePreference: StoredThemePreference;
  monthlyBudgetMinor: number | null;
  updatedAt: string;
}

export interface UpdateAppPreferencesInput {
  themePreference?: StoredThemePreference;
  /** Pass null to clear the monthly budget cap; omit (undefined) to keep existing value */
  monthlyBudgetMinor?: number | null;
}

const DEFAULT_APP_PREFERENCES: AppPreferences = {
  themePreference: 'system',
  monthlyBudgetMinor: null,
  updatedAt: '2026-11-19T00:00:00.000Z',
};

function isValidThemePreference(val: unknown): val is StoredThemePreference {
  return val === 'system' || val === 'light' || val === 'dark';
}

export async function getAppPreferences(): Promise<AppPreferences> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<AppPreferencesRow>(
    'SELECT * FROM app_preferences WHERE id = 1;'
  );
  if (!row) {
    return DEFAULT_APP_PREFERENCES;
  }
  return {
    themePreference: isValidThemePreference(row.theme_preference)
      ? row.theme_preference
      : 'system',
    monthlyBudgetMinor:
      row.monthly_budget_minor === null || row.monthly_budget_minor === undefined
        ? null
        : Number(row.monthly_budget_minor),
    updatedAt: row.updated_at,
  };
}

export async function updateAppPreferences(
  patch: UpdateAppPreferencesInput
): Promise<AppPreferences> {
  const db = await getDatabase();
  const current = await getAppPreferences();

  const nextTheme =
    patch.themePreference !== undefined
      ? patch.themePreference
      : current.themePreference;

  if (!isValidThemePreference(nextTheme)) {
    throw new SubscriptionValidationError(
      `Unsupported theme preference: ${String(nextTheme)}`
    );
  }

  let nextBudget: number | null = current.monthlyBudgetMinor;
  if ('monthlyBudgetMinor' in patch) {
    if (patch.monthlyBudgetMinor === null) {
      nextBudget = null;
    } else if (patch.monthlyBudgetMinor !== undefined) {
      if (!isValidMinorAmount(patch.monthlyBudgetMinor)) {
        throw new SubscriptionValidationError(
          'Monthly budget must be a positive integer in minor units (paise)'
        );
      }
      nextBudget = patch.monthlyBudgetMinor;
    }
  }

  const nowIso = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO app_preferences (
      id,
      theme_preference,
      monthly_budget_minor,
      updated_at
    ) VALUES (1, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      theme_preference = excluded.theme_preference,
      monthly_budget_minor = excluded.monthly_budget_minor,
      updated_at = excluded.updated_at;`,
    [nextTheme, nextBudget, nowIso]
  );

  return getAppPreferences();
}
