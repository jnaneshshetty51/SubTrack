import { useFocusEffect } from 'expo-router';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  ExternalLink,
  Eye,
  HelpCircle,
  IndianRupee,
  Info,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Target,
  Trash2,
  Upload,
  X,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import {
  AppButton,
  AppCard,
  AppInput,
  AppText,
  ScreenContainer,
  SectionHeader,
  SubTrackLogo,
  useToast,
} from '../../src/components';
import {
  APP_CONFIG,
  DELETE_ALL_DATA_CONFIRMATION_DIALOG,
  LAYOUT,
  LEGAL_AND_SUPPORT_CONFIG,
  RADIUS,
  REMINDER_OPTIONS,
  SPACING,
  ThemePreference,
} from '../../src/constants';
import {
  useNotificationSettings,
  usePreviewMode,
  useSubscriptions,
  useTheme,
} from '../../src/hooks';
import { exportSubscriptionsToCsv } from '../../src/services/export';
import { importSubscriptionsFromCsv } from '../../src/services/import';
import {
  formatInrFromMinorUnits,
  majorAmountToMinorUnits,
} from '../../src/utils';

interface SettingItemProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badgeText?: string;
  badgeColor?: string;
  badgeBg?: string;
  rightElement?: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  isLast?: boolean;
}

function SettingRow({
  icon,
  title,
  subtitle,
  badgeText,
  badgeColor,
  badgeBg,
  rightElement,
  onPress,
  accessibilityLabel,
  isLast = false,
}: SettingItemProps): React.JSX.Element {
  const { colors } = useTheme();
  const resolvedBadgeColor = badgeColor ?? colors.primary;
  const resolvedBadgeBg = badgeBg ?? colors.lightPurple;

  const rowContent = (
    <View
      style={[
        styles.settingRow,
        !isLast && {
          borderBottomWidth: 1,
          borderBottomColor: colors.borderSubtle,
        },
      ]}
    >
      <View
        style={[
          styles.settingIconBox,
          { backgroundColor: colors.lightPurple },
        ]}
      >
        {icon}
      </View>
      <View style={styles.settingContent}>
        <AppText variant="body" weight="semibold" color={colors.textPrimary}>
          {title}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {subtitle}
        </AppText>
      </View>

      {rightElement ? (
        rightElement
      ) : badgeText ? (
        <View style={[styles.badge, { backgroundColor: resolvedBadgeBg }]}>
          <AppText
            variant="caption"
            weight="semibold"
            color={resolvedBadgeColor}
          >
            {badgeText}
          </AppText>
        </View>
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        style={({ pressed }) => [pressed && styles.rowPressed]}
      >
        {rowContent}
      </Pressable>
    );
  }

  return rowContent;
}

const APPEARANCE_OPTIONS: ReadonlyArray<{
  value: ThemePreference;
  label: string;
}> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen(): React.JSX.Element {
  const {
    colors,
    shadows,
    preference,
    isDark,
    monthlyBudgetMinor,
    setPreference,
    setMonthlyBudgetMinor,
  } = useTheme();
  const { showToast } = useToast();
  const { subscriptions, deleteAllData, refreshSubscriptions } =
    useSubscriptions();
  const { isPreviewMode, togglePreviewMode, setPreviewMode } = usePreviewMode();
  const {
    settings,
    permission,
    displayStatus,
    reconciling,
    warningMessage,
    setRemindersEnabled,
    setDefaultReminderDays,
    managePermissions,
    refreshNotificationState,
  } = useNotificationSettings();

  const [exportingCsv, setExportingCsv] = useState<boolean>(false);
  const [importingCsv, setImportingCsv] = useState<boolean>(false);
  const [importSheetOpen, setImportSheetOpen] = useState<boolean>(false);
  const [csvImportText, setCsvImportText] = useState<string>('');
  const [budgetSheetOpen, setBudgetSheetOpen] = useState<boolean>(false);
  const [budgetInputText, setBudgetInputText] = useState<string>('');
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [deletingData, setDeletingData] = useState<boolean>(false);
  const [dataFeedback, setDataFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [activeAboutPanel, setActiveAboutPanel] = useState<
    'privacy' | 'support' | 'licenses' | null
  >(null);

  useFocusEffect(
    useCallback(() => {
      void refreshNotificationState();
      void refreshSubscriptions();
    }, [refreshNotificationState, refreshSubscriptions])
  );

  const handleOpenBudgetSheet = useCallback(() => {
    setBudgetInputText(
      monthlyBudgetMinor ? String(Math.round(monthlyBudgetMinor / 100)) : ''
    );
    setBudgetError(null);
    setBudgetSheetOpen(true);
  }, [monthlyBudgetMinor]);

  const handleSaveBudget = useCallback(async () => {
    const trimmed = budgetInputText.trim();
    if (!trimmed) {
      await setMonthlyBudgetMinor(null);
      setBudgetSheetOpen(false);
      showToast({ message: 'Monthly budget cleared', type: 'info' });
      return;
    }

    try {
      const minor = majorAmountToMinorUnits(trimmed);
      await setMonthlyBudgetMinor(minor);
      setBudgetSheetOpen(false);
      showToast({
        message: `Monthly budget set to ${formatInrFromMinorUnits(minor)}`,
        type: 'success',
      });
    } catch (err) {
      setBudgetError(
        err instanceof Error ? err.message : 'Enter a valid positive INR amount'
      );
    }
  }, [budgetInputText, setMonthlyBudgetMinor, showToast]);

  const handleRunCsvImport = useCallback(async () => {
    if (!csvImportText.trim() || importingCsv) {
      return;
    }
    setImportingCsv(true);
    setDataFeedback(null);
    try {
      const result = await importSubscriptionsFromCsv(csvImportText);
      await refreshSubscriptions();
      setImportSheetOpen(false);
      setCsvImportText('');

      if (result.importedCount > 0) {
        const msg = `Imported ${result.importedCount} ${
          result.importedCount === 1 ? 'subscription' : 'subscriptions'
        }${
          result.skippedDuplicateCount > 0
            ? ` (${result.skippedDuplicateCount} duplicates skipped)`
            : ''
        }.`;
        setDataFeedback({ type: 'success', message: msg });
        showToast({ message: msg, type: 'success' });
      } else if (result.skippedDuplicateCount > 0) {
        setDataFeedback({
          type: 'warning',
          message: `All ${result.skippedDuplicateCount} records already exist locally.`,
        });
      } else {
        setDataFeedback({
          type: 'error',
          message:
            result.errors[0] ??
            'No valid subscription rows were found in the pasted CSV.',
        });
      }
    } catch (err) {
      setDataFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'CSV import failed. Check format.',
      });
    } finally {
      setImportingCsv(false);
    }
  }, [csvImportText, importingCsv, refreshSubscriptions, showToast]);

  const handleExportCsv = useCallback(async () => {
    if (exportingCsv) {
      return;
    }
    setExportingCsv(true);
    setDataFeedback(null);

    try {
      const result = await exportSubscriptionsToCsv();
      if (result.status === 'shared') {
        const msg = `Exported ${result.recordCount} ${
          result.recordCount === 1 ? 'subscription' : 'subscriptions'
        } to ${result.filename}.`;
        setDataFeedback({ type: 'success', message: msg });
        showToast({ message: 'CSV export ready', type: 'success' });
      } else if (result.status === 'canceled') {
        setDataFeedback(null);
      } else if (result.status === 'unavailable') {
        setDataFeedback({
          type: 'warning',
          message:
            result.errorMessage ??
            'File sharing is not available on this device.',
        });
      } else {
        setDataFeedback({
          type: 'error',
          message:
            result.errorMessage ??
            'Could not export subscriptions. Please try again.',
        });
      }
    } catch (error) {
      setDataFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'An unexpected error occurred during CSV export.',
      });
    } finally {
      setExportingCsv(false);
    }
  }, [exportingCsv, showToast]);

  const performDeleteAllData = useCallback(async () => {
    setDeletingData(true);
    setDataFeedback(null);
    try {
      const result = await deleteAllData();
      setPreviewMode(false);
      await refreshNotificationState();
      setDataFeedback({
        type: 'success',
        message: `All local data deleted (${result.deletedSubscriptionsCount} ${
          result.deletedSubscriptionsCount === 1
            ? 'subscription'
            : 'subscriptions'
        } removed and ${result.canceledNotificationsCount} scheduled ${
          result.canceledNotificationsCount === 1 ? 'reminder' : 'reminders'
        } canceled).`,
      });
      showToast({ message: 'All local data cleared', type: 'info' });
    } catch (error) {
      setDataFeedback({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Failed to delete local data. Please try again.',
      });
    } finally {
      setDeletingData(false);
    }
  }, [deleteAllData, refreshNotificationState, setPreviewMode, showToast]);

  const handleConfirmDeleteAllData = useCallback(() => {
    Alert.alert(
      DELETE_ALL_DATA_CONFIRMATION_DIALOG.title,
      DELETE_ALL_DATA_CONFIRMATION_DIALOG.message,
      [
        {
          text: DELETE_ALL_DATA_CONFIRMATION_DIALOG.cancelLabel,
          style: 'cancel',
        },
        {
          text: DELETE_ALL_DATA_CONFIRMATION_DIALOG.confirmLabel,
          style: 'destructive',
          onPress: () => {
            void performDeleteAllData();
          },
        },
      ],
      { cancelable: true }
    );
  }, [performDeleteAllData]);

  const handlePrivacyPolicyPress = useCallback(async () => {
    if (LEGAL_AND_SUPPORT_CONFIG.privacyPolicyUrl) {
      try {
        await Linking.openURL(LEGAL_AND_SUPPORT_CONFIG.privacyPolicyUrl);
        return;
      } catch {
        // Fall back to in-app offline privacy summary
      }
    }
    setActiveAboutPanel((prev) => (prev === 'privacy' ? null : 'privacy'));
  }, []);

  const handleSupportPress = useCallback(async () => {
    if (LEGAL_AND_SUPPORT_CONFIG.supportEmail) {
      try {
        await Linking.openURL(
          `mailto:${LEGAL_AND_SUPPORT_CONFIG.supportEmail}?subject=${encodeURIComponent(
            `${APP_CONFIG.name} Support`
          )}`
        );
        return;
      } catch {
        // Fall back to in-app support panel
      }
    }
    if (LEGAL_AND_SUPPORT_CONFIG.supportUrl) {
      try {
        await Linking.openURL(LEGAL_AND_SUPPORT_CONFIG.supportUrl);
        return;
      } catch {
        // Fall back to in-app support panel
      }
    }
    setActiveAboutPanel((prev) => (prev === 'support' ? null : 'support'));
  }, []);

  const handleLicensesPress = useCallback(() => {
    setActiveAboutPanel((prev) => (prev === 'licenses' ? null : 'licenses'));
  }, []);

  const statusBadgeColors =
    displayStatus === 'Enabled'
      ? { bg: colors.successLight, text: colors.success }
      : displayStatus === 'Permission denied'
      ? { bg: colors.dangerLight, text: colors.danger }
      : displayStatus === 'Permission unavailable'
      ? { bg: colors.warningLight, text: colors.warning }
      : { bg: colors.surface, text: colors.textSecondary };

  return (
    <ScreenContainer scrollable>
      {/* Header */}
      <View style={styles.headerBlock}>
        <AppText variant="heading" weight="bold" color={colors.textPrimary}>
          Settings
        </AppText>
        <AppText variant="bodySmall" color={colors.textSecondary}>
          Appearance, notifications, data export & app info
        </AppText>
      </View>

      {/* 1. General & Appearance */}
      <SectionHeader
        title="General"
        subtitle="Theme, currency & application defaults"
      />
      <AppCard variant="elevated" style={styles.groupCard}>
        {/* Interactive Appearance Switcher */}
        <View
          style={[
            styles.appearanceBlock,
            { borderBottomColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.appearanceHeader}>
            <View
              style={[
                styles.settingIconBox,
                { backgroundColor: colors.lightPurple },
              ]}
            >
              {isDark ? (
                <Moon size={18} color={colors.primary} />
              ) : (
                <Sun size={18} color={colors.primary} />
              )}
            </View>
            <View style={styles.settingContent}>
              <AppText variant="body" weight="semibold">
                Appearance
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                Choose light, dark, or match device setting
              </AppText>
            </View>
          </View>

          <View
            style={[
              styles.segmentedTrack,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSubtle,
              },
            ]}
            accessibilityRole="radiogroup"
          >
            {APPEARANCE_OPTIONS.map((opt) => {
              const selected = preference === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setPreference(opt.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Theme ${opt.label}`}
                  style={[
                    styles.appearanceChip,
                    selected && [
                      shadows.sm,
                      { backgroundColor: colors.card },
                    ],
                  ]}
                >
                  {opt.value === 'system' ? (
                    <Smartphone
                      size={14}
                      color={selected ? colors.primary : colors.textSecondary}
                    />
                  ) : opt.value === 'light' ? (
                    <Sun
                      size={14}
                      color={selected ? colors.primary : colors.textSecondary}
                    />
                  ) : (
                    <Moon
                      size={14}
                      color={selected ? colors.primary : colors.textSecondary}
                    />
                  )}
                  <AppText
                    variant="caption"
                    weight={selected ? 'bold' : 'medium'}
                    color={selected ? colors.primary : colors.textSecondary}
                  >
                    {opt.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <SettingRow
          icon={<Target size={18} color={colors.primary} />}
          title="Monthly budget cap"
          subtitle="Track recurring spending against a monthly INR target"
          badgeText={
            monthlyBudgetMinor
              ? formatInrFromMinorUnits(monthlyBudgetMinor)
              : 'Set budget'
          }
          onPress={handleOpenBudgetSheet}
          accessibilityLabel="Monthly budget cap"
        />
        <SettingRow
          icon={<IndianRupee size={18} color={colors.primary} />}
          title="Default currency"
          subtitle="Indian Rupee (₹) — Used across totals and forecasts"
          badgeText={APP_CONFIG.defaultCurrency}
        />
        <SettingRow
          icon={<Info size={18} color={colors.primary} />}
          title="App version"
          subtitle={`${APP_CONFIG.name} · Offline-first build`}
          badgeText={`v${APP_CONFIG.version}`}
          isLast
        />
      </AppCard>

      {/* 2. Notifications Section */}
      <SectionHeader
        title="Notifications"
        subtitle="Best-effort local reminders scheduled on your device"
      />
      <AppCard variant="elevated" style={styles.groupCard}>
        <SettingRow
          icon={<Bell size={18} color={colors.primary} />}
          title="Renewal reminders"
          subtitle="Get notified before your subscriptions renew."
          rightElement={
            <Switch
              value={settings.remindersEnabled}
              disabled={reconciling}
              onValueChange={(value) => {
                void setRemindersEnabled(value);
              }}
              trackColor={{ false: colors.border, true: colors.lightPurple }}
              thumbColor={
                settings.remindersEnabled ? colors.primary : colors.white
              }
              accessibilityLabel="Renewal reminders"
            />
          }
        />

        <SettingRow
          icon={<ShieldCheck size={18} color={colors.primary} />}
          title="Permission status"
          subtitle={
            permission.status === 'granted' ||
            permission.status === 'provisional'
              ? 'Operating-system notifications are allowed'
              : permission.status === 'denied'
              ? 'Notifications are blocked in device system settings'
              : permission.status === 'unavailable'
              ? 'Notifications are not supported in this environment'
              : 'Permission has not been granted yet'
          }
          badgeText={displayStatus}
          badgeBg={statusBadgeColors.bg}
          badgeColor={statusBadgeColors.text}
        />

        <SettingRow
          icon={<Clock size={18} color={colors.primary} />}
          title="Notification time"
          subtitle="Local device time for scheduled renewal alerts"
          badgeText="9:00 AM"
          isLast={permission.granted}
        />

        {!permission.granted && permission.status !== 'unavailable' ? (
          <View style={styles.managePermissionBlock}>
            <AppButton
              title="Manage notification permissions"
              onPress={() => {
                void managePermissions();
              }}
              variant="secondary"
              size="md"
              fullWidth
              leftIcon={<ExternalLink size={16} color={colors.primary} />}
              accessibilityLabel="Manage notification permissions"
            />
          </View>
        ) : null}
      </AppCard>

      {/* Default Reminder Timing Card */}
      <AppCard variant="elevated" style={styles.timingCard}>
        <AppText variant="body" weight="semibold">
          Default reminder timing
        </AppText>
        <AppText
          variant="caption"
          color={colors.textSecondary}
          style={styles.timingDescription}
        >
          Default lead time for new subscriptions. Existing per-subscription
          reminder preferences take precedence.
        </AppText>

        <View style={styles.chipGrid} accessibilityRole="radiogroup">
          {REMINDER_OPTIONS.map((option) => {
            const selected = settings.defaultReminderDays === option.days;
            return (
              <Pressable
                key={option.days}
                onPress={() => {
                  void setDefaultReminderDays(option.days);
                }}
                disabled={reconciling}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`Default reminder ${option.label}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? colors.lightPurple
                      : colors.surface,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
              >
                <AppText
                  variant="bodySmall"
                  weight={selected ? 'semibold' : 'regular'}
                  color={selected ? colors.primary : colors.textPrimary}
                >
                  {option.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      {warningMessage ? (
        <View
          style={[
            styles.warningBanner,
            {
              backgroundColor: colors.warningLight,
              borderColor: colors.warning,
            },
          ]}
          accessibilityRole="alert"
        >
          <AlertCircle size={18} color={colors.warning} />
          <AppText
            variant="caption"
            color={colors.textPrimary}
            style={styles.warningText}
          >
            {warningMessage}
          </AppText>
        </View>
      ) : null}

      {/* 3. Data Management Section */}
      <SectionHeader
        title="Data management"
        subtitle="Portable CSV backup & full local device reset"
      />
      <AppCard variant="elevated" style={styles.dataCard}>
        <View style={styles.dataActionBlock}>
          <View style={styles.dataHeaderRow}>
            <View
              style={[
                styles.settingIconBox,
                { backgroundColor: colors.lightPurple },
              ]}
            >
              <Download size={18} color={colors.primary} />
            </View>
            <View style={styles.settingContent}>
              <AppText variant="body" weight="semibold">
                Export subscriptions
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                Export all subscriptions as a CSV file ({subscriptions.length}{' '}
                {subscriptions.length === 1 ? 'record' : 'records'} stored)
              </AppText>
            </View>
          </View>

          <AppButton
            title="Export subscriptions"
            onPress={() => {
              void handleExportCsv();
            }}
            variant="secondary"
            size="md"
            fullWidth
            loading={exportingCsv}
            disabled={exportingCsv || deletingData || importingCsv}
            leftIcon={<Download size={16} color={colors.primary} />}
            accessibilityLabel="Export subscriptions"
          />
        </View>

        <View
          style={[styles.dataDivider, { backgroundColor: colors.borderSubtle }]}
        />

        {/* Import Subscriptions from CSV Backup */}
        <View style={styles.dataActionBlock}>
          <View style={styles.dataHeaderRow}>
            <View
              style={[
                styles.settingIconBox,
                { backgroundColor: colors.lightPurple },
              ]}
            >
              <Upload size={18} color={colors.primary} />
            </View>
            <View style={styles.settingContent}>
              <AppText variant="body" weight="semibold">
                Import from CSV backup
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                Restore subscriptions from a SubTicker CSV export offline
              </AppText>
            </View>
          </View>

          <AppButton
            title="Import from CSV"
            onPress={() => setImportSheetOpen(true)}
            variant="outline"
            size="md"
            fullWidth
            disabled={exportingCsv || deletingData || importingCsv}
            leftIcon={<Upload size={16} color={colors.textPrimary} />}
            accessibilityLabel="Import from CSV"
          />
        </View>

        <View
          style={[styles.dataDivider, { backgroundColor: colors.borderSubtle }]}
        />

        <View style={styles.dataActionBlock}>
          <View style={styles.dataHeaderRow}>
            <View
              style={[
                styles.dangerIconBox,
                { backgroundColor: colors.dangerLight },
              ]}
            >
              <Trash2 size={18} color={colors.danger} />
            </View>
            <View style={styles.settingContent}>
              <AppText variant="body" weight="semibold" color={colors.danger}>
                Delete all local data
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                Permanently remove all subscriptions and cancel all scheduled
                reminders on this device
              </AppText>
            </View>
          </View>

          <AppButton
            title="Delete all local data"
            onPress={handleConfirmDeleteAllData}
            variant="danger"
            size="md"
            fullWidth
            loading={deletingData}
            disabled={deletingData || exportingCsv}
            leftIcon={<Trash2 size={16} color={colors.white} />}
            accessibilityLabel="Delete all local data"
          />
        </View>
      </AppCard>

      {dataFeedback ? (
        <View
          style={[
            styles.feedbackBanner,
            dataFeedback.type === 'success' && {
              backgroundColor: colors.successLight,
              borderColor: colors.success,
            },
            dataFeedback.type === 'warning' && {
              backgroundColor: colors.warningLight,
              borderColor: colors.warning,
            },
            dataFeedback.type === 'error' && {
              backgroundColor: colors.dangerLight,
              borderColor: colors.danger,
            },
          ]}
          accessibilityRole="alert"
        >
          {dataFeedback.type === 'success' ? (
            <CheckCircle2 size={18} color={colors.success} />
          ) : (
            <AlertCircle
              size={18}
              color={
                dataFeedback.type === 'error' ? colors.danger : colors.warning
              }
            />
          )}
          <AppText
            variant="caption"
            color={colors.textPrimary}
            style={styles.warningText}
          >
            {dataFeedback.message}
          </AppText>
        </View>
      ) : null}

      {/* Developer & Design Preview (Development builds only — hidden in production) */}
      {typeof __DEV__ !== 'undefined' && __DEV__ ? (
        <>
          <SectionHeader
            title="Developer & design preview"
            subtitle="Optional sample cards when no real subscriptions are saved"
          />
          <AppCard variant="elevated" style={styles.groupCard}>
            <SettingRow
              icon={<Eye size={18} color={colors.primary} />}
              title="Sample preview data"
              subtitle="Toggle clearly labeled sample cards to inspect UI components"
              rightElement={
                <Switch
                  value={isPreviewMode}
                  onValueChange={togglePreviewMode}
                  trackColor={{
                    false: colors.border,
                    true: colors.lightPurple,
                  }}
                  thumbColor={isPreviewMode ? colors.primary : colors.white}
                  accessibilityLabel="Toggle sample preview data"
                />
              }
              isLast
            />
          </AppCard>
        </>
      ) : null}

      {/* 4. About Section */}
      <SectionHeader
        title="About"
        subtitle="Application metadata, privacy policy & open-source notices"
      />
      <AppCard variant="elevated" style={styles.groupCard}>
        <View
          style={[
            styles.brandBannerRow,
            { borderBottomColor: colors.borderSubtle },
          ]}
        >
          <SubTrackLogo
            variant="horizontal"
            theme={isDark ? 'white' : 'light'}
            size={34}
          />
          <View
            style={[styles.badge, { backgroundColor: colors.lightPurple }]}
          >
            <AppText variant="caption" weight="semibold" color={colors.primary}>
              v{APP_CONFIG.version}
            </AppText>
          </View>
        </View>
        <SettingRow
          icon={<Info size={18} color={colors.primary} />}
          title="App name & version"
          subtitle={`${APP_CONFIG.name} · v${APP_CONFIG.version}`}
          badgeText={`v${APP_CONFIG.version}`}
        />
        <SettingRow
          icon={<ShieldCheck size={18} color={colors.primary} />}
          title="Privacy Policy"
          subtitle={
            LEGAL_AND_SUPPORT_CONFIG.privacyPolicyUrl
              ? 'View external Privacy Policy'
              : 'Offline-first privacy summary (tap to view)'
          }
          badgeText={
            LEGAL_AND_SUPPORT_CONFIG.privacyPolicyUrl
              ? 'External'
              : 'Offline summary'
          }
          onPress={() => {
            void handlePrivacyPolicyPress();
          }}
          accessibilityLabel="Privacy Policy"
        />
        <SettingRow
          icon={<HelpCircle size={18} color={colors.primary} />}
          title="Support / Contact"
          subtitle={
            LEGAL_AND_SUPPORT_CONFIG.supportEmail ??
            LEGAL_AND_SUPPORT_CONFIG.supportUrl ??
            'Support contact configuration status (tap to view)'
          }
          badgeText={
            LEGAL_AND_SUPPORT_CONFIG.supportEmail ||
            LEGAL_AND_SUPPORT_CONFIG.supportUrl
              ? 'Contact'
              : 'Pending URL'
          }
          badgeBg={
            LEGAL_AND_SUPPORT_CONFIG.supportEmail ||
            LEGAL_AND_SUPPORT_CONFIG.supportUrl
              ? colors.lightPurple
              : colors.warningLight
          }
          badgeColor={
            LEGAL_AND_SUPPORT_CONFIG.supportEmail ||
            LEGAL_AND_SUPPORT_CONFIG.supportUrl
              ? colors.primary
              : colors.warning
          }
          onPress={() => {
            void handleSupportPress();
          }}
          accessibilityLabel="Support and Contact"
        />
        <SettingRow
          icon={<Code2 size={18} color={colors.primary} />}
          title="Open-source licenses"
          subtitle="Third-party packages & open-source attributions"
          badgeText={`${LEGAL_AND_SUPPORT_CONFIG.openSourceLicensesSummary.length} packages`}
          onPress={handleLicensesPress}
          accessibilityLabel="Open-source licenses"
          isLast
        />
      </AppCard>

      {activeAboutPanel === 'privacy' ? (
        <AppCard variant="elevated" style={styles.aboutDetailCard}>
          <AppText variant="body" weight="semibold" style={styles.aboutTitle}>
            Offline-First Privacy Summary
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {LEGAL_AND_SUPPORT_CONFIG.offlinePrivacySummary}
          </AppText>
          {!LEGAL_AND_SUPPORT_CONFIG.privacyPolicyUrl ? (
            <View
              style={[
                styles.releaseBlockerNote,
                { backgroundColor: colors.warningLight },
              ]}
            >
              <AppText
                variant="caption"
                weight="semibold"
                color={colors.warning}
              >
                {LEGAL_AND_SUPPORT_CONFIG.releaseBlockerNotice}
              </AppText>
            </View>
          ) : null}
        </AppCard>
      ) : null}

      {activeAboutPanel === 'support' ? (
        <AppCard variant="elevated" style={styles.aboutDetailCard}>
          <AppText variant="body" weight="semibold" style={styles.aboutTitle}>
            Support & Contact Configuration
          </AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            No external support email or URL has been configured for this build
            yet. Before submitting SubTicker to Google Play Store or Apple App
            Store, set a verified production support email or support URL in
            src/constants/app.ts (LEGAL_AND_SUPPORT_CONFIG).
          </AppText>
        </AppCard>
      ) : null}

      {activeAboutPanel === 'licenses' ? (
        <AppCard variant="elevated" style={styles.aboutDetailCard}>
          <AppText variant="body" weight="semibold" style={styles.aboutTitle}>
            Open-Source Software Notices
          </AppText>
          <View style={styles.licensesList}>
            {LEGAL_AND_SUPPORT_CONFIG.openSourceLicensesSummary.map((pkg) => (
              <View
                key={pkg.name}
                style={[
                  styles.licenseItem,
                  { borderTopColor: colors.borderSubtle },
                ]}
              >
                <View style={styles.licenseHeaderRow}>
                  <AppText variant="bodySmall" weight="semibold">
                    {pkg.name}
                  </AppText>
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: colors.lightPurple },
                    ]}
                  >
                    <AppText
                      variant="caption"
                      weight="semibold"
                      color={colors.primary}
                    >
                      {pkg.license}
                    </AppText>
                  </View>
                </View>
                <AppText variant="caption" color={colors.textSecondary}>
                  {pkg.purpose}
                </AppText>
              </View>
            ))}
          </View>
        </AppCard>
      ) : null}

      {/* Monthly Budget Bottom Sheet */}
      <Modal
        visible={budgetSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setBudgetSheetOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}
            onPress={() => setBudgetSheetOpen(false)}
          >
            <Pressable
              style={[
                styles.sheetContainer,
                { backgroundColor: colors.surfaceElevated },
              ]}
              onPress={() => undefined}
            >
              <View
                style={[styles.sheetHandle, { backgroundColor: colors.border }]}
              />
              <View style={styles.sheetHeaderRow}>
                <AppText variant="subtitle" weight="bold">
                  Monthly budget cap
                </AppText>
                <Pressable
                  onPress={() => setBudgetSheetOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Close budget modal"
                  style={styles.sheetCloseBtn}
                >
                  <X size={20} color={colors.textPrimary} />
                </Pressable>
              </View>

              <AppInput
                label="Monthly target (INR)"
                placeholder="e.g. 2500"
                value={budgetInputText}
                onChangeText={(txt) => {
                  setBudgetInputText(txt);
                  setBudgetError(null);
                }}
                errorText={budgetError ?? undefined}
                helperText="Leave empty and tap Save to remove the budget bar from Home."
                keyboardType="decimal-pad"
                leftAdornment={
                  <IndianRupee size={18} color={colors.textTertiary} />
                }
                containerStyle={styles.sheetInputSpacing}
              />

              <AppButton
                title="Save budget"
                onPress={() => {
                  void handleSaveBudget();
                }}
                variant="primary"
                size="lg"
                fullWidth
              />
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* CSV Import Bottom Sheet */}
      <Modal
        visible={importSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setImportSheetOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}
            onPress={() => setImportSheetOpen(false)}
          >
            <Pressable
              style={[
                styles.sheetContainer,
                { backgroundColor: colors.surfaceElevated },
              ]}
              onPress={() => undefined}
            >
              <View
                style={[styles.sheetHandle, { backgroundColor: colors.border }]}
              />
              <View style={styles.sheetHeaderRow}>
                <AppText variant="subtitle" weight="bold">
                  Import CSV backup
                </AppText>
                <Pressable
                  onPress={() => setImportSheetOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Close CSV import modal"
                  style={styles.sheetCloseBtn}
                >
                  <X size={20} color={colors.textPrimary} />
                </Pressable>
              </View>

              <AppInput
                label="Paste SubTicker CSV content"
                placeholder="id,name,category,amount,currency,billing_interval,billing_unit,next_renewal_date,..."
                value={csvImportText}
                onChangeText={setCsvImportText}
                multiline
                numberOfLines={6}
                helperText="Duplicate IDs are automatically skipped so existing records are never overwritten."
                containerStyle={styles.sheetInputSpacing}
              />

              <AppButton
                title="Restore subscriptions"
                onPress={() => {
                  void handleRunCsvImport();
                }}
                variant="primary"
                size="lg"
                fullWidth
                loading={importingCsv}
                disabled={!csvImportText.trim() || importingCsv}
              />
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    marginBottom: SPACING.lg,
  },
  groupCard: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.lg,
  },
  appearanceBlock: {
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    gap: SPACING.sm,
  },
  appearanceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  segmentedTrack: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: 4,
  },
  appearanceChip: {
    flex: 1,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.sm,
    gap: 6,
  },
  brandBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
  },
  timingCard: {
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  timingDescription: {
    marginTop: 2,
    marginBottom: SPACING.sm,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    minHeight: LAYOUT.minTouchTarget,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  managePermissionBlock: {
    paddingVertical: SPACING.sm,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  warningText: {
    flex: 1,
    marginLeft: SPACING.xs,
  },
  dataCard: {
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  dataActionBlock: {
    gap: SPACING.sm,
  },
  dataHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dataDivider: {
    height: 1,
    marginVertical: SPACING.md,
  },
  dangerIconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: LAYOUT.minTouchTarget + 16,
    paddingVertical: SPACING.sm,
  },
  rowPressed: {
    opacity: 0.72,
  },
  settingIconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  settingContent: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  badge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  aboutDetailCard: {
    padding: SPACING.md,
    marginBottom: SPACING.lg,
    gap: SPACING.xs,
  },
  aboutTitle: {
    marginBottom: 2,
  },
  releaseBlockerNote: {
    marginTop: SPACING.xs,
    padding: SPACING.xs,
    borderRadius: RADIUS.sm,
  },
  licensesList: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  licenseItem: {
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    gap: 2,
  },
  licenseHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  flex: {
    flex: 1,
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
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  sheetCloseBtn: {
    width: LAYOUT.minTouchTarget,
    height: LAYOUT.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetInputSpacing: {
    marginBottom: SPACING.md,
  },
});
