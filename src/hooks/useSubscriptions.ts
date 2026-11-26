import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  archiveSubscription,
  createSubscription,
  deleteAllLocalData,
  DeleteAllLocalDataResult,
  deleteSubscription,
  getAllSubscriptions,
  getSubscriptionById,
  initializeDatabase,
  markSubscriptionPaidAndAdvance,
  pauseSubscription,
  restoreSubscription,
  resumeSubscription,
  updateSubscription,
} from '../db';
import {
  calculateDashboardOverview,
  DashboardBillingOverview,
} from '../services/billing';
import { reconcileScheduledNotifications } from '../services/notificationScheduler';
import {
  CreateSubscriptionInput,
  SpendingSummary,
  Subscription,
  UpdateSubscriptionInput,
} from '../types';
import { calculateSpendingSummary } from '../utils';

export interface UseSubscriptionsValue {
  subscriptions: ReadonlyArray<Subscription>;
  upcomingSubscriptions: ReadonlyArray<Subscription>;
  summary: SpendingSummary;
  overview: DashboardBillingOverview;
  loading: boolean;
  initialized: boolean;
  error: string | null;
  refreshSubscriptions: () => Promise<void>;
  create: (input: CreateSubscriptionInput) => Promise<Subscription>;
  update: (id: string, input: UpdateSubscriptionInput) => Promise<Subscription>;
  remove: (id: string) => Promise<boolean>;
  pause: (id: string) => Promise<Subscription>;
  resume: (id: string) => Promise<Subscription>;
  archive: (id: string) => Promise<Subscription>;
  restore: (id: string, targetStatus?: 'paused' | 'active') => Promise<Subscription>;
  markPaid: (id: string) => Promise<Subscription>;
  getById: (id: string) => Promise<Subscription | null>;
  deleteAllData: () => Promise<DeleteAllLocalDataResult>;
}

const SubscriptionsContext = createContext<UseSubscriptionsValue | null>(null);

export function SubscriptionsProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const [subscriptions, setSubscriptions] = useState<ReadonlyArray<Subscription>>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [initialized, setInitialized] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const inflightRefreshRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshSubscriptions = useCallback(async (): Promise<void> => {
    if (inflightRefreshRef.current) {
      return inflightRefreshRef.current;
    }

    const task = (async () => {
      if (isMountedRef.current) {
        setLoading(true);
        setError(null);
      }
      try {
        await initializeDatabase();
        const rows = await getAllSubscriptions();
        if (isMountedRef.current) {
          setSubscriptions(rows);
          setInitialized(true);
          setError(null);
        }
        void reconcileScheduledNotifications();
      } catch (err) {
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
          console.error('[SubTicker] SQLite refresh error:', err);
        }
        if (isMountedRef.current) {
          setError(
            'Unable to load your subscriptions from local storage. Please try again.'
          );
        }
      } finally {
        inflightRefreshRef.current = null;
        if (isMountedRef.current) {
          setLoading(false);
        }
      }
    })();

    inflightRefreshRef.current = task;
    return task;
  }, []);

  useEffect(() => {
    void refreshSubscriptions();
  }, [refreshSubscriptions]);

  const create = useCallback(
    async (input: CreateSubscriptionInput): Promise<Subscription> => {
      setError(null);
      const created = await createSubscription(input);
      const all = await getAllSubscriptions();
      if (isMountedRef.current) {
        setSubscriptions(all);
      }
      void reconcileScheduledNotifications();
      return created;
    },
    []
  );

  const update = useCallback(
    async (id: string, input: UpdateSubscriptionInput): Promise<Subscription> => {
      setError(null);
      const updated = await updateSubscription(id, input);
      const all = await getAllSubscriptions();
      if (isMountedRef.current) {
        setSubscriptions(all);
      }
      void reconcileScheduledNotifications();
      return updated;
    },
    []
  );

  const remove = useCallback(async (id: string): Promise<boolean> => {
    setError(null);
    const deleted = await deleteSubscription(id);
    if (deleted) {
      const all = await getAllSubscriptions();
      if (isMountedRef.current) {
        setSubscriptions(all);
      }
      void reconcileScheduledNotifications();
    }
    return deleted;
  }, []);

  const pause = useCallback(async (id: string): Promise<Subscription> => {
    setError(null);
    const updated = await pauseSubscription(id);
    const all = await getAllSubscriptions();
    if (isMountedRef.current) {
      setSubscriptions(all);
    }
    void reconcileScheduledNotifications();
    return updated;
  }, []);

  const resume = useCallback(async (id: string): Promise<Subscription> => {
    setError(null);
    const updated = await resumeSubscription(id);
    const all = await getAllSubscriptions();
    if (isMountedRef.current) {
      setSubscriptions(all);
    }
    void reconcileScheduledNotifications();
    return updated;
  }, []);

  const archive = useCallback(async (id: string): Promise<Subscription> => {
    setError(null);
    const updated = await archiveSubscription(id);
    const all = await getAllSubscriptions();
    if (isMountedRef.current) {
      setSubscriptions(all);
    }
    void reconcileScheduledNotifications();
    return updated;
  }, []);

  const restore = useCallback(
    async (
      id: string,
      targetStatus: 'paused' | 'active' = 'paused'
    ): Promise<Subscription> => {
      setError(null);
      const updated = await restoreSubscription(id, targetStatus);
      const all = await getAllSubscriptions();
      if (isMountedRef.current) {
        setSubscriptions(all);
      }
      void reconcileScheduledNotifications();
      return updated;
    },
    []
  );

  const markPaid = useCallback(async (id: string): Promise<Subscription> => {
    setError(null);
    const updated = await markSubscriptionPaidAndAdvance(id);
    const all = await getAllSubscriptions();
    if (isMountedRef.current) {
      setSubscriptions(all);
    }
    void reconcileScheduledNotifications();
    return updated;
  }, []);

  const getById = useCallback(async (id: string): Promise<Subscription | null> => {
    return getSubscriptionById(id);
  }, []);

  const deleteAllData = useCallback(async (): Promise<DeleteAllLocalDataResult> => {
    setError(null);
    const result = await deleteAllLocalData();
    if (isMountedRef.current) {
      setSubscriptions([]);
    }
    return result;
  }, []);

  const overview = useMemo<DashboardBillingOverview>(
    () => calculateDashboardOverview(subscriptions, { upcomingLimit: 5 }),
    [subscriptions]
  );

  const upcomingSubscriptions = useMemo<ReadonlyArray<Subscription>>(
    () => overview.upcomingRenewals.map((item) => item.subscription),
    [overview]
  );

  const summary = useMemo<SpendingSummary>(
    () => calculateSpendingSummary(subscriptions),
    [subscriptions]
  );

  const contextValue = useMemo<UseSubscriptionsValue>(
    () => ({
      subscriptions,
      upcomingSubscriptions,
      summary,
      overview,
      loading,
      initialized,
      error,
      refreshSubscriptions,
      create,
      update,
      remove,
      pause,
      resume,
      archive,
      restore,
      markPaid,
      getById,
      deleteAllData,
    }),
    [
      subscriptions,
      upcomingSubscriptions,
      summary,
      overview,
      loading,
      initialized,
      error,
      refreshSubscriptions,
      create,
      update,
      remove,
      pause,
      resume,
      archive,
      restore,
      markPaid,
      getById,
      deleteAllData,
    ]
  );

  return React.createElement(
    SubscriptionsContext.Provider,
    { value: contextValue },
    children
  );
}

export function useSubscriptions(): UseSubscriptionsValue {
  const context = useContext(SubscriptionsContext);
  if (!context) {
    throw new Error('useSubscriptions must be used within a SubscriptionsProvider');
  }
  return context;
}
