import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { PREVIEW_SAMPLE_SUBSCRIPTIONS } from '../constants';
import { SpendingSummary, Subscription } from '../types';
import { calculateSpendingSummary } from '../utils';
import { useSubscriptions } from './useSubscriptions';

interface PreviewModeContextValue {
  isPreviewMode: boolean;
  togglePreviewMode: () => void;
  setPreviewMode: (enabled: boolean) => void;
  subscriptions: ReadonlyArray<Subscription>;
  summary: SpendingSummary;
  findPreviewSubscription: (id?: string) => Subscription;
}

const PreviewModeContext = createContext<PreviewModeContextValue | null>(null);

export function PreviewModeProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(false);
  const { subscriptions: dbSubscriptions } = useSubscriptions();

  const togglePreviewMode = useCallback(() => {
    if (typeof __DEV__ !== 'undefined' && !__DEV__) {
      return;
    }
    setIsPreviewMode((prev) => !prev);
  }, []);

  const setPreviewModeSafe = useCallback((enabled: boolean) => {
    if (typeof __DEV__ !== 'undefined' && !__DEV__ && enabled) {
      return;
    }
    setIsPreviewMode(enabled);
  }, []);

  const subscriptions = useMemo<ReadonlyArray<Subscription>>(
    () =>
      isPreviewMode && (typeof __DEV__ === 'undefined' || __DEV__)
        ? PREVIEW_SAMPLE_SUBSCRIPTIONS
        : dbSubscriptions,
    [isPreviewMode, dbSubscriptions]
  );

  const summary = useMemo<SpendingSummary>(
    () => calculateSpendingSummary(subscriptions),
    [subscriptions]
  );

  const findPreviewSubscription = useCallback(
    (id?: string): Subscription => {
      if (id) {
        const fromDb = dbSubscriptions.find((item) => item.id === id);
        if (fromDb) {
          return fromDb;
        }
        const fromPreview = PREVIEW_SAMPLE_SUBSCRIPTIONS.find((item) => item.id === id);
        if (fromPreview) {
          return fromPreview;
        }
      }
      return dbSubscriptions[0] ?? PREVIEW_SAMPLE_SUBSCRIPTIONS[0];
    },
    [dbSubscriptions]
  );

  const value = useMemo<PreviewModeContextValue>(
    () => ({
      isPreviewMode,
      togglePreviewMode,
      setPreviewMode: setPreviewModeSafe,
      subscriptions,
      summary,
      findPreviewSubscription,
    }),
    [
      isPreviewMode,
      togglePreviewMode,
      setPreviewModeSafe,
      subscriptions,
      summary,
      findPreviewSubscription,
    ]
  );

  return <PreviewModeContext.Provider value={value}>{children}</PreviewModeContext.Provider>;
}

export function usePreviewMode(): PreviewModeContextValue {
  const context = useContext(PreviewModeContext);
  if (!context) {
    throw new Error('usePreviewMode must be used within a PreviewModeProvider');
  }
  return context;
}
