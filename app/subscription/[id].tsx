import {
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  FolderKanban,
  Info,
  Link2,
  MoreVertical,
  PauseCircle,
  PlayCircle,
  Repeat,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {
  AppButton,
  AppCard,
  AppText,
  EmptyState,
  renderSubscriptionCategoryIcon,
  ScreenContainer,
  SectionHeader,
  useToast,
} from '../../src/components';
import { LAYOUT, RADIUS, SPACING } from '../../src/constants';
import { useSubscriptions, useTheme } from '../../src/hooks';
import {
  calculateMonthlyEquivalent,
  calculateYearlyEquivalent,
   evaluateSubscriptionRenewal,
  formatBillingFrequency,
  formatInrFromMinorUnits,
  formatSubscriptionOriginalAmount,
} from '../../src/services/billing';
import {
  DELETE_SUBSCRIPTION_DIALOG_CONFIG,
  evaluateOutdatedRenewalDateForResume,
  PAUSE_SUBSCRIPTION_EXPLANATION,
  validateSafeCancellationUrl,
} from '../../src/services/subscriptionManagement';
import { Subscription } from '../../src/types';
import {
  formatCategoryLabel,
  formatReminderLabel,
  formatRenewalDate,
} from '../../src/utils';

export default function SubscriptionDetailsScreen(): React.JSX.Element {
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const params = useLocalSearchParams<{ id?: string }>();
  const subscriptionId = typeof params.id === 'string' ? params.id.trim() : '';

  const {
    subscriptions,
    getById,
    pause,
    resume,
    archive,
    restore,
    markPaid,
    remove,
  } = useSubscriptions();

  const [subscription, setSubscription] = useState<Subscription | null>(
    () => subscriptions.find((item) => item.id === subscriptionId) ?? null
  );
  const [loading, setLoading] = useState<boolean>(!subscription);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [actionInProgress, setActionInProgress] = useState<boolean>(false);
  const [overflowMenuVisible, setOverflowMenuVisible] = useState<boolean>(false);

  const actionLockRef = useRef<boolean>(false);

  const loadSubscriptionDetails = useCallback(async () => {
    if (!subscriptionId) {
      setSubscription(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const record = await getById(subscriptionId);
      setSubscription(record);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load subscription details from SQLite.'
      );
    } finally {
      setLoading(false);
    }
  }, [subscriptionId, getById]);

  useFocusEffect(
    useCallback(() => {
      void loadSubscriptionDetails();
    }, [loadSubscriptionDetails])
  );

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/subscriptions');
    }
  }, [router]);

  const handleEdit = useCallback(() => {
    if (!subscription || actionInProgress) {
      return;
    }
    setOverflowMenuVisible(false);
    router.push(`/subscription/edit/${subscription.id}`);
  }, [subscription, actionInProgress, router]);

  const runGuardedAction = useCallback(
    async (task: () => Promise<void>) => {
      if (actionLockRef.current) {
        return;
      }
      actionLockRef.current = true;
      setActionInProgress(true);
      setActionError(null);
      try {
        await task();
      } catch (err) {
        setActionError(
          err instanceof Error
            ? err.message
            : 'Operation failed. Please try again.'
        );
      } finally {
        actionLockRef.current = false;
        setActionInProgress(false);
      }
    },
    []
  );

  const handleMarkPaid = useCallback(() => {
    if (!subscription) {
      return;
    }
    setOverflowMenuVisible(false);
    void runGuardedAction(async () => {
      const updated = await markPaid(subscription.id);
      setSubscription(updated);
      const nextFormatted = formatRenewalDate(updated.next_renewal_date);
      setStatusFeedback(
        `Marked paid. Next renewal advanced to ${nextFormatted}.`
      );
      showToast({
        message: `Marked paid · Next: ${nextFormatted}`,
        type: 'success',
      });
    });
  }, [subscription, markPaid, runGuardedAction, showToast]);

  const handlePause = useCallback(() => {
    if (!subscription) {
      return;
    }
    setOverflowMenuVisible(false);
    void runGuardedAction(async () => {
      const updated = await pause(subscription.id);
      setSubscription(updated);
      setStatusFeedback(
        `Subscription paused. ${PAUSE_SUBSCRIPTION_EXPLANATION}`
      );
      showToast({ message: 'Subscription paused', type: 'info' });
    });
  }, [subscription, pause, runGuardedAction, showToast]);

  const executeResumeToActive = useCallback(
    (sub: Subscription) => {
      void runGuardedAction(async () => {
        const updated = await resume(sub.id);
        setSubscription(updated);
        setStatusFeedback(
          'Subscription resumed and included in active spending totals.'
        );
        showToast({ message: 'Subscription resumed', type: 'success' });
      });
    },
    [resume, runGuardedAction, showToast]
  );

  const handleResume = useCallback(() => {
    if (!subscription) {
      return;
    }
    setOverflowMenuVisible(false);

    const check = evaluateOutdatedRenewalDateForResume(subscription);
    if (check.requiresReview) {
      Alert.alert(check.promptTitle, check.promptMessage, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Resume as-is',
          onPress: () => executeResumeToActive(subscription),
        },
        {
          text: 'Update renewal date',
          onPress: () => router.push(`/subscription/edit/${subscription.id}`),
        },
      ]);
      return;
    }

    executeResumeToActive(subscription);
  }, [subscription, executeResumeToActive, router]);

  const handleArchive = useCallback(() => {
    if (!subscription) {
      return;
    }
    setOverflowMenuVisible(false);
    void runGuardedAction(async () => {
      const updated = await archive(subscription.id);
      setSubscription(updated);
      setStatusFeedback(
        'Subscription archived and excluded from active spending totals.'
      );
      showToast({ message: 'Subscription archived', type: 'info' });
    });
  }, [subscription, archive, runGuardedAction, showToast]);

  const handleRestore = useCallback(() => {
    if (!subscription) {
      return;
    }
    setOverflowMenuVisible(false);

    // Default restore to 'paused' so outdated renewal dates are reviewed before active tracking
    void runGuardedAction(async () => {
      const updated = await restore(subscription.id, 'paused');
      setSubscription(updated);
      const check = evaluateOutdatedRenewalDateForResume(updated);
      if (check.requiresReview) {
        setStatusFeedback(
          `Subscription restored to Paused. Please review its outdated renewal date (${check.storedRenewalDate}) before resuming active tracking.`
        );
      } else {
        setStatusFeedback(
          'Subscription restored to Paused. Tap "Resume Subscription" when you are ready to include it in active spending.'
        );
      }
    });
  }, [subscription, restore, runGuardedAction]);

  const handleDeleteWithConfirmation = useCallback(() => {
    if (!subscription || actionInProgress) {
      return;
    }
    setOverflowMenuVisible(false);

    Alert.alert(
      DELETE_SUBSCRIPTION_DIALOG_CONFIG.title,
      DELETE_SUBSCRIPTION_DIALOG_CONFIG.message,
      [
        {
          text: DELETE_SUBSCRIPTION_DIALOG_CONFIG.cancelLabel,
          style: 'cancel',
        },
        {
          text: DELETE_SUBSCRIPTION_DIALOG_CONFIG.confirmLabel,
          style: 'destructive',
          onPress: () => {
            void runGuardedAction(async () => {
              const deleted = await remove(subscription.id);
              if (deleted) {
                showToast({ message: 'Subscription deleted', type: 'info' });
                handleBack();
              } else {
                setActionError('Subscription could not be deleted.');
              }
            });
          },
        },
      ]
    );
  }, [
    subscription,
    actionInProgress,
    remove,
    runGuardedAction,
    handleBack,
    showToast,
  ]);

  const handleOpenCancellationUrl = useCallback(async () => {
    if (!subscription?.cancellation_url) {
      return;
    }
    const validation = validateSafeCancellationUrl(subscription.cancellation_url);
    if (!validation.isValid || !validation.normalizedUrl) {
      Alert.alert(
        'Invalid URL',
        'This cancellation link is not a valid HTTP or HTTPS web address.'
      );
      return;
    }

    try {
      const supported = await Linking.canOpenURL(validation.normalizedUrl);
      if (!supported) {
        Alert.alert(
          'Cannot open link',
          `Your device could not open ${validation.normalizedUrl}.`
        );
        return;
      }
      await Linking.openURL(validation.normalizedUrl);
    } catch {
      Alert.alert(
        'Cannot open link',
        'An error occurred while opening the cancellation page.'
      );
    }
  }, [subscription]);

  if (loading && !subscription) {
    return (
      <ScreenContainer scrollable={false}>
        <Stack.Screen options={{ title: 'Subscription details' }} />
        <View style={styles.centeredBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText
            variant="bodySmall"
            color={colors.textSecondary}
            style={styles.loadingText}
          >
            Loading subscription details...
          </AppText>
        </View>
      </ScreenContainer>
    );
  }

  if (loadError) {
    return (
      <ScreenContainer scrollable={false}>
        <Stack.Screen options={{ title: 'Subscription details' }} />
        <View style={styles.centeredBox}>
          <EmptyState
            icon={<AlertTriangle size={28} color={colors.danger} />}
            title="Could not load subscription"
            description={loadError}
            actionLabel="Retry"
            onActionPress={() => {
              void loadSubscriptionDetails();
            }}
            secondaryActionLabel="Go back"
            onSecondaryActionPress={handleBack}
          />
        </View>
      </ScreenContainer>
    );
  }

  if (!subscription) {
    return (
      <ScreenContainer scrollable={false}>
        <Stack.Screen options={{ title: 'Subscription details' }} />
        <View style={styles.centeredBox}>
          <EmptyState
            icon={<AlertTriangle size={28} color={colors.danger} />}
            title="Subscription not found"
            description="This subscription could not be found in local storage. It may have been deleted."
            actionLabel="Go back"
            onActionPress={handleBack}
          />
        </View>
      </ScreenContainer>
    );
  }

  const amountMinor =
    subscription.amount_minor ??
    subscription.amountMinor ??
    Math.round((subscription.amount ?? 0) * 100);
  const billingInterval =
    subscription.billing_interval ?? subscription.billingInterval ?? 1;
  const billingUnit =
    subscription.billing_unit ?? subscription.billingUnit ?? 'month';
  const renewalDateStr =
    subscription.next_renewal_date ?? subscription.nextRenewalDate;

  const monthlyEquivalentMinor = calculateMonthlyEquivalent(subscription);
  const yearlyEquivalentMinor = calculateYearlyEquivalent(subscription);

  const renewalEval = evaluateSubscriptionRenewal(subscription);

  const isActive = subscription.status === 'active';
  const isPaused = subscription.status === 'paused';
  const isArchived = subscription.status === 'archived';

  const statusBadge = isActive
    ? {
        bg: colors.successLight,
        text: colors.success,
        label: 'Active',
        icon: <CheckCircle2 size={14} color={colors.success} />,
      }
    : isPaused
    ? {
        bg: colors.surface,
        text: colors.textSecondary,
        label: 'Paused',
        icon: <PauseCircle size={14} color={colors.textSecondary} />,
      }
    : {
        bg: colors.surface,
        text: colors.textTertiary,
        label: 'Archived',
        icon: <Archive size={14} color={colors.textTertiary} />,
      };

  const daysRemainingDisplay = isActive
    ? renewalEval.statusLabel
    : isPaused
    ? `${renewalEval.statusLabel} (Paused)`
    : `${renewalEval.statusLabel} (Archived)`;

  return (
    <ScreenContainer scrollable edges={['bottom', 'left', 'right']}>
      <Stack.Screen
        options={{
          title: subscription.name,
          headerLeft: () => (
            <Pressable
              onPress={handleBack}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={styles.headerIconBtn}
            >
              <ArrowLeft size={20} color={colors.textPrimary} />
            </Pressable>
          ),
          headerRight: () => (
            <View style={styles.headerRightRow}>
              <Pressable
                onPress={handleEdit}
                disabled={actionInProgress}
                accessibilityRole="button"
                accessibilityLabel="Edit subscription"
                style={styles.headerIconBtn}
              >
                <Edit3 size={19} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => setOverflowMenuVisible(true)}
                disabled={actionInProgress}
                accessibilityRole="button"
                accessibilityLabel="More subscription actions"
                style={styles.headerIconBtn}
              >
                <MoreVertical size={20} color={colors.textPrimary} />
              </Pressable>
            </View>
          ),
        }}
      />

      {/* Status Feedback or Error Banner */}
      {statusFeedback ? (
        <AppCard variant="tinted" style={styles.feedbackBanner}>
          <View style={styles.feedbackRow}>
            <Info size={18} color={colors.primary} />
            <AppText
              variant="caption"
              color={colors.textPrimary}
              style={styles.feedbackText}
            >
              {statusFeedback}
            </AppText>
          </View>
        </AppCard>
      ) : null}

      {actionError ? (
        <View
          style={[
            styles.errorBanner,
            {
              backgroundColor: colors.dangerLight,
              borderColor: colors.danger,
            },
          ]}
          accessibilityRole="alert"
        >
          <AlertCircle size={18} color={colors.danger} />
          <AppText
            variant="caption"
            color={colors.danger}
            style={styles.feedbackText}
          >
            {actionError}
          </AppText>
        </View>
      ) : null}

      {/* Main Summary Card */}
      <AppCard variant="elevated" style={styles.heroCard}>
        <View
          style={[
            styles.categoryIconLarge,
            {
              backgroundColor: isArchived
                ? colors.surface
                : colors.lightPurple,
            },
          ]}
        >
          {renderSubscriptionCategoryIcon(
            subscription.category,
            isArchived ? colors.textTertiary : colors.primary,
            28
          )}
        </View>

        <AppText variant="title" weight="bold" align="center">
          {subscription.name}
        </AppText>

        <AppText
          variant="bodySmall"
          color={colors.textSecondary}
          align="center"
          style={styles.categorySubtitle}
        >
          {formatCategoryLabel(subscription.category)}
        </AppText>

        <View style={styles.amountRow}>
          <AppText
            variant="display"
            weight="bold"
            color={colors.primary}
            numeric
          >
            {formatSubscriptionOriginalAmount(
              amountMinor,
              subscription.currency
            )}
          </AppText>
        </View>

        <AppText
          variant="bodySmall"
          weight="medium"
          color={colors.textSecondary}
        >
          {formatBillingFrequency(billingInterval, billingUnit)}
        </AppText>

        <View
          style={[
            styles.heroStatusPill,
            { backgroundColor: statusBadge.bg },
          ]}
        >
          {statusBadge.icon}
          <AppText
            variant="caption"
            weight="semibold"
            color={statusBadge.text}
            style={styles.heroStatusText}
          >
            {statusBadge.label}
          </AppText>
        </View>
      </AppCard>

      {/* Billing Details Section */}
      <SectionHeader
        title="Billing details"
        subtitle="Monthly and annual figures are estimated normalized spending"
      />
      <AppCard variant="elevated" style={styles.detailsCard}>
        <View style={styles.detailRow}>
          <View style={styles.detailLabelGroup}>
            <Repeat size={16} color={colors.primary} />
            <AppText variant="bodySmall" color={colors.textSecondary}>
              Original billing amount
            </AppText>
          </View>
          <AppText variant="bodySmall" weight="semibold" numeric>
            {formatSubscriptionOriginalAmount(
              amountMinor,
              subscription.currency
            )}
          </AppText>
        </View>

        <View
          style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
        />

        <View style={styles.detailRow}>
          <View style={styles.detailLabelGroup}>
            <Repeat size={16} color={colors.primary} />
            <AppText variant="bodySmall" color={colors.textSecondary}>
              Billing interval
            </AppText>
          </View>
          <AppText variant="bodySmall" weight="semibold">
            {formatBillingFrequency(billingInterval, billingUnit)}
          </AppText>
        </View>

        <View
          style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
        />

        <View style={styles.detailRow}>
          <View style={styles.detailLabelGroup}>
            <FolderKanban size={16} color={colors.primary} />
            <View>
              <AppText variant="bodySmall" color={colors.textSecondary}>
                Monthly equivalent
              </AppText>
              <AppText variant="caption" color={colors.textTertiary}>
                Estimated normalized spending
              </AppText>
            </View>
          </View>
          <AppText variant="bodySmall" weight="semibold" numeric>
            {formatInrFromMinorUnits(monthlyEquivalentMinor)} / mo
          </AppText>
        </View>

        <View
          style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
        />

        <View style={styles.detailRow}>
          <View style={styles.detailLabelGroup}>
            <FolderKanban size={16} color={colors.primary} />
            <View>
              <AppText variant="bodySmall" color={colors.textSecondary}>
                Annual equivalent
              </AppText>
              <AppText variant="caption" color={colors.textTertiary}>
                Estimated normalized spending
              </AppText>
            </View>
          </View>
          <AppText variant="bodySmall" weight="semibold" numeric>
            {formatInrFromMinorUnits(yearlyEquivalentMinor)} / yr
          </AppText>
        </View>

        <View
          style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
        />

        <View style={styles.detailRow}>
          <View style={styles.detailLabelGroup}>
            <Calendar size={16} color={colors.primary} />
            <AppText variant="bodySmall" color={colors.textSecondary}>
              Next renewal date
            </AppText>
          </View>
          <AppText variant="bodySmall" weight="semibold" numeric>
            {formatRenewalDate(renewalDateStr)}
          </AppText>
        </View>

        <View
          style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
        />

        <View style={styles.detailRow}>
          <View style={styles.detailLabelGroup}>
            <Clock size={16} color={colors.primary} />
            <View>
              <AppText variant="bodySmall" color={colors.textSecondary}>
                Days until renewal
              </AppText>
              {renewalEval.overdueExplanation ? (
                <AppText variant="caption" color={colors.danger}>
                  {renewalEval.overdueExplanation}
                </AppText>
              ) : null}
            </View>
          </View>
          <AppText
            variant="bodySmall"
            weight="semibold"
            color={
              isActive && renewalEval.isOverdue
                ? colors.danger
                : colors.textPrimary
            }
          >
            {daysRemainingDisplay}
          </AppText>
        </View>

        {renewalEval.projectedRenewalNote ? (
          <>
            <View
              style={[
                styles.divider,
                { backgroundColor: colors.borderSubtle },
              ]}
            />
            <View style={styles.detailRow}>
              <View style={styles.detailLabelGroup}>
                <Calendar size={16} color={colors.primary} />
                <View>
                  <AppText variant="bodySmall" color={colors.textSecondary}>
                    Next projected renewal
                  </AppText>
                  <AppText variant="caption" color={colors.textTertiary}>
                    Projected from recurrence schedule (not marked paid)
                  </AppText>
                </View>
              </View>
              <AppText
                variant="bodySmall"
                weight="semibold"
                color={colors.primary}
                numeric
              >
                {renewalEval.formattedProjectedDate}
              </AppText>
            </View>
          </>
        ) : null}

        <View
          style={[styles.divider, { backgroundColor: colors.borderSubtle }]}
        />

        <View style={styles.detailRow}>
          <View style={styles.detailLabelGroup}>
            <Bell size={16} color={colors.primary} />
            <AppText variant="bodySmall" color={colors.textSecondary}>
              Reminder preference
            </AppText>
          </View>
          <AppText variant="bodySmall" weight="semibold">
            {formatReminderLabel(
              subscription.reminderPreference,
              subscription.reminder_days
            )}
          </AppText>
        </View>
      </AppCard>

      {/* Cancellation Information Section */}
      <SectionHeader
        title="Cancellation information"
        subtitle="SubTicker tracks your plans locally and does not cancel accounts on your behalf"
      />
      <AppCard variant="elevated" style={styles.notesCard}>
        <View style={styles.notesRow}>
          <FileText size={16} color={colors.textTertiary} />
          <AppText
            variant="bodySmall"
            color={
              subscription.cancellation_notes
                ? colors.textPrimary
                : colors.textSecondary
            }
            style={styles.notesText}
          >
            {subscription.cancellation_notes || 'No cancellation notes added.'}
          </AppText>
        </View>

        {subscription.cancellation_url ? (
          <>
            <View
              style={[
                styles.divider,
                { backgroundColor: colors.borderSubtle },
              ]}
            />
            <View style={styles.urlBlock}>
              <View style={styles.notesRow}>
                <Link2 size={16} color={colors.primary} />
                <AppText
                  variant="caption"
                  color={colors.textSecondary}
                  numberOfLines={2}
                  style={styles.notesText}
                >
                  {subscription.cancellation_url}
                </AppText>
              </View>

              <AppButton
                title="Open cancellation page"
                onPress={() => {
                  void handleOpenCancellationUrl();
                }}
                variant="secondary"
                size="md"
                fullWidth
                leftIcon={<ExternalLink size={16} color={colors.primary} />}
                style={styles.openUrlBtn}
                accessibilityLabel="Open cancellation page in browser"
              />
            </View>
          </>
        ) : null}
      </AppCard>

      {/* Status-Appropriate Actions */}
      <SectionHeader title="Actions" />
      <View style={styles.actionsBlock}>
        {isActive ? (
          <AppButton
            title="Mark paid & advance cycle"
            onPress={handleMarkPaid}
            variant="primary"
            size="lg"
            fullWidth
            disabled={actionInProgress}
            leftIcon={<CheckCircle2 size={18} color={colors.white} />}
            style={styles.actionBtnSpacing}
          />
        ) : null}

        <AppButton
          title="Edit Subscription"
          onPress={handleEdit}
          variant={isActive ? 'secondary' : 'primary'}
          size={isActive ? 'md' : 'lg'}
          fullWidth
          disabled={actionInProgress}
          leftIcon={
            <Edit3
              size={18}
              color={isActive ? colors.primary : colors.white}
            />
          }
          style={styles.actionBtnSpacing}
        />

        {isActive ? (
          <AppButton
            title="Pause Subscription"
            onPress={handlePause}
            variant="secondary"
            size="md"
            fullWidth
            disabled={actionInProgress}
            leftIcon={<PauseCircle size={18} color={colors.primary} />}
            style={styles.actionBtnSpacing}
          />
        ) : null}

        {isPaused ? (
          <AppButton
            title="Resume Subscription"
            onPress={handleResume}
            variant="secondary"
            size="md"
            fullWidth
            disabled={actionInProgress}
            leftIcon={<PlayCircle size={18} color={colors.primary} />}
            style={styles.actionBtnSpacing}
          />
        ) : null}

        {isActive || isPaused ? (
          <AppButton
            title="Archive Subscription"
            onPress={handleArchive}
            variant="outline"
            size="md"
            fullWidth
            disabled={actionInProgress}
            leftIcon={<Archive size={18} color={colors.textPrimary} />}
            style={styles.actionBtnSpacing}
          />
        ) : null}

        {isArchived ? (
          <AppButton
            title="Restore Subscription"
            onPress={handleRestore}
            variant="secondary"
            size="md"
            fullWidth
            disabled={actionInProgress}
            leftIcon={<ArchiveRestore size={18} color={colors.primary} />}
            style={styles.actionBtnSpacing}
          />
        ) : null}

        <Pressable
          onPress={handleDeleteWithConfirmation}
          disabled={actionInProgress}
          accessibilityRole="button"
          accessibilityLabel="Delete Subscription"
          style={({ pressed }) => [
            styles.deleteButton,
            {
              backgroundColor: colors.dangerLight,
              borderColor: colors.danger,
            },
            pressed && styles.deleteButtonPressed,
            actionInProgress && styles.disabledBtn,
          ]}
        >
          <Trash2 size={18} color={colors.danger} />
          <AppText
            variant="bodySmall"
            weight="semibold"
            color={colors.danger}
            style={styles.deleteButtonText}
          >
            Delete Subscription
          </AppText>
        </Pressable>
      </View>

      {/* Overflow Menu Modal */}
      <Modal
        visible={overflowMenuVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setOverflowMenuVisible(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}
          onPress={() => setOverflowMenuVisible(false)}
        >
          <Pressable
            style={[
              styles.sheetContainer,
              { backgroundColor: colors.surfaceElevated },
            ]}
            onPress={() => undefined}
          >
            <View
              style={[
                styles.sheetHandle,
                { backgroundColor: colors.border },
              ]}
            />
            <View style={styles.sheetHeader}>
              <AppText variant="subtitle" weight="bold" numberOfLines={1}>
                {subscription.name}
              </AppText>
              <Pressable
                onPress={() => setOverflowMenuVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close menu"
                style={styles.headerIconBtn}
              >
                <X size={18} color={colors.textPrimary} />
              </Pressable>
            </View>

            <Pressable
              onPress={handleEdit}
              accessibilityRole="button"
              style={styles.sheetActionRow}
            >
              <Edit3 size={18} color={colors.textPrimary} />
              <AppText variant="body" style={styles.sheetActionText}>
                Edit Subscription
              </AppText>
            </Pressable>

            {isActive ? (
              <Pressable
                onPress={handlePause}
                accessibilityRole="button"
                style={styles.sheetActionRow}
              >
                <PauseCircle size={18} color={colors.textPrimary} />
                <AppText variant="body" style={styles.sheetActionText}>
                  Pause Subscription
                </AppText>
              </Pressable>
            ) : null}

            {isPaused ? (
              <Pressable
                onPress={handleResume}
                accessibilityRole="button"
                style={styles.sheetActionRow}
              >
                <PlayCircle size={18} color={colors.textPrimary} />
                <AppText variant="body" style={styles.sheetActionText}>
                  Resume Subscription
                </AppText>
              </Pressable>
            ) : null}

            {isActive || isPaused ? (
              <Pressable
                onPress={handleArchive}
                accessibilityRole="button"
                style={styles.sheetActionRow}
              >
                <Archive size={18} color={colors.textPrimary} />
                <AppText variant="body" style={styles.sheetActionText}>
                  Archive Subscription
                </AppText>
              </Pressable>
            ) : null}

            {isArchived ? (
              <Pressable
                onPress={handleRestore}
                accessibilityRole="button"
                style={styles.sheetActionRow}
              >
                <ArchiveRestore size={18} color={colors.textPrimary} />
                <AppText variant="body" style={styles.sheetActionText}>
                  Restore Subscription
                </AppText>
              </Pressable>
            ) : null}

            <Pressable
              onPress={handleDeleteWithConfirmation}
              accessibilityRole="button"
              style={styles.sheetActionRow}
            >
              <Trash2 size={18} color={colors.danger} />
              <AppText
                variant="body"
                weight="semibold"
                color={colors.danger}
                style={styles.sheetActionText}
              >
                Delete Subscription
              </AppText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  centeredBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: SPACING.sm,
  },
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIconBtn: {
    width: LAYOUT.minTouchTarget,
    height: LAYOUT.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackBanner: {
    marginBottom: SPACING.md,
    padding: SPACING.sm,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.md,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  feedbackText: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
  heroCard: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
    marginBottom: SPACING.lg,
  },
  categoryIconLarge: {
    width: 60,
    height: 60,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  categorySubtitle: {
    marginTop: 2,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: SPACING.sm,
    marginBottom: 2,
  },
  heroStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    marginTop: SPACING.md,
  },
  heroStatusText: {
    marginLeft: 6,
  },
  detailsCard: {
    marginBottom: SPACING.lg,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs + 2,
  },
  detailLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flex: 1,
    paddingRight: SPACING.sm,
  },
  divider: {
    height: 1,
    marginVertical: SPACING.xs,
  },
  notesCard: {
    marginBottom: SPACING.lg,
  },
  notesRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.xs,
  },
  notesText: {
    flex: 1,
  },
  urlBlock: {
    marginTop: SPACING.xs,
  },
  openUrlBtn: {
    marginTop: SPACING.sm,
  },
  actionsBlock: {
    marginBottom: SPACING.xl,
  },
  actionBtnSpacing: {
    marginBottom: SPACING.sm,
  },
  deleteButton: {
    minHeight: LAYOUT.minTouchTarget,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    marginTop: SPACING.xs,
  },
  deleteButtonPressed: {
    opacity: 0.82,
  },
  disabledBtn: {
    opacity: 0.5,
  },
  deleteButtonText: {
    marginLeft: SPACING.xs,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: RADIUS.full,
    alignSelf: 'center',
    marginBottom: SPACING.sm,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  sheetActionRow: {
    minHeight: LAYOUT.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  sheetActionText: {
    marginLeft: SPACING.sm,
  },
});
