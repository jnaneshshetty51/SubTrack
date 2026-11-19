import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';
import {
  createThemeShadows,
  DARK_COLORS,
  LIGHT_COLORS,
  ResolvedThemeMode,
  ThemeColors,
  ThemePreference,
  ThemeShadows,
} from '../constants/theme';
import { getAppPreferences, updateAppPreferences } from '../db/preferences';

export interface ThemeContextValue {
  preference: ThemePreference;
  mode: ResolvedThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  shadows: ThemeShadows;
  monthlyBudgetMinor: number | null;
  setPreference: (pref: ThemePreference) => void;
  setMonthlyBudgetMinor: (budgetMinor: number | null) => Promise<void>;
  refreshPreferences: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: 'system',
  mode: 'light',
  isDark: false,
  colors: LIGHT_COLORS,
  shadows: createThemeShadows('light'),
  monthlyBudgetMinor: null,
  setPreference: () => {},
  setMonthlyBudgetMinor: async () => {},
  refreshPreferences: async () => {},
});

export function ThemeProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [monthlyBudgetMinor, setMonthlyBudgetMinorState] = useState<
    number | null
  >(null);

  const refreshPreferences = useCallback(async () => {
    try {
      const prefs = await getAppPreferences();
      setPreferenceState(prefs.themePreference);
      setMonthlyBudgetMinorState(prefs.monthlyBudgetMinor);
    } catch {
      // Keep defaults if DB is still initializing
    }
  }, []);

  useEffect(() => {
    void refreshPreferences();
  }, [refreshPreferences]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    void updateAppPreferences({ themePreference: next }).catch(() => {});
  }, []);

  const setMonthlyBudgetMinor = useCallback(
    async (budgetMinor: number | null) => {
      const updated = await updateAppPreferences({
        monthlyBudgetMinor: budgetMinor,
      });
      setMonthlyBudgetMinorState(updated.monthlyBudgetMinor);
    },
    []
  );

  const mode: ResolvedThemeMode =
    preference === 'system'
      ? systemScheme === 'dark'
        ? 'dark'
        : 'light'
      : preference;

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      mode,
      isDark: mode === 'dark',
      colors: mode === 'dark' ? DARK_COLORS : LIGHT_COLORS,
      shadows: createThemeShadows(mode),
      monthlyBudgetMinor,
      setPreference,
      setMonthlyBudgetMinor,
      refreshPreferences,
    }),
    [
      preference,
      mode,
      monthlyBudgetMinor,
      setPreference,
      setMonthlyBudgetMinor,
      refreshPreferences,
    ]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
