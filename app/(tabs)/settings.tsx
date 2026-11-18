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
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import {
  AppButton,
  AppCard,
  AppText,
  ScreenContainer,
  SectionHeader,
  SubTrackLogo,
} from '../../src/components';
import {
  APP_CONFIG,
  COLORS,
  DELETE_ALL_DATA_CONFIRMATION_DIALOG,
  LAYOUT,
  LEGAL_AND_SUPPORT_CONFIG,
  RADIUS,
  REMINDER_OPTIONS,
  SPACING,
} from '../../src/constants';
import {
  useNotificationSettings,
  usePreviewMode,
  useSubscriptions,
} from '../../src/hooks';
import { exportSubscriptionsToCsv } from '../../src/services/export';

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
  badgeColor = COLORS.primary,
  badgeBg = COLORS.lightPurple,
  rightElement,
  onPress,
  accessibilityLabel,
  isLast = false,
}: SettingItemProps): React.JSX.Element {
  const rowContent = (
    <View style={[styles.settingRow, !isLast && styles.settingRowBorder]}>
      <View style={styles.settingIconBox}>{icon}</View>
      <View style={styles.settingContent}>
        <AppText variant="body" weight="semibold">
          {title}
        </AppText>
        <AppText variant="caption" color={COLORS.textSecondary}>
          {subtitle}
        </AppText>
      </View>

      {rightElement ? (
        rightElement
      ) : badgeText ? (
        <View style={[styles.badge, { backgroundColor: badgeBg }]}>
          <AppText variant="caption" weight="semibold" color={badgeColor}>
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

export default function SettingsScreen(): React.JSX.Element {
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

  const handleExportCsv = useCallback(async () => {
    if (exportingCsv) {
      return;
    }
    setExportingCsv(true);
    setDataFeedback(null);

    try {
      const result = await exportSubscriptionsToCsv();
      if (result.status === 'shared') {
        setDataFeedback({
          type: 'success',
          message: `Exported ${result.recordCount} ${
            result.recordCount === 1 ? 'subscription' : 'subscriptions'
          } to ${result.filename}.`,
        });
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
  }, [exportingCsv]);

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
  }, [deleteAllData, refreshNotificationState, setPreviewMode]);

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
      ? { bg: COLORS.successLight, text: COLORS.success }
      : displayStatus === 'Permission denied'
      ? { bg: COLORS.dangerLight, text: COLORS.danger }
      : displayStatus === 'Permission unavailable'
      ? { bg: COLORS.warningLight, text: COLORS.warning }
      : { bg: COLORS.surface, text: COLORS.textSecondary };

  return (
    <ScreenContainer scrollable>
      {/* Header */}
      <View style={styles.headerBlock}>
        <AppText variant="heading" weight="bold">
          Settings
        </AppText>
        <AppText variant="bodySmall" color={COLORS.textSecondary}>
          Preferences, renewal notifications, data export & app info
        </AppText>
      </View>

      {/* 1. General Section */}
      <SectionHeader
        title="General"
        subtitle="Currency, appearance & application defaults"
      />
      <AppCard variant="outlined" style={styles.groupCard}>
        <SettingRow
          icon={<IndianRupee size={18} color={COLORS.primary} />}
          title="Default currency"
          subtitle="Indian Rupee (₹) — Used across spending totals and forecasts"
          badgeText={APP_CONFIG.defaultCurrency}
        />
        <SettingRow
          icon={<Sun size={18} color={COLORS.primary} />}
          title="App appearance"
          subtitle="Minimal high-contrast light theme"
          badgeText={APP_CONFIG.appearance}
        />
        <SettingRow
          icon={<Info size={18} color={COLORS.primary} />}
          title="App version"
          subtitle={`${APP_CONFIG.name} • Production offline-first build`}
          badgeText={`v${APP_CONFIG.version}`}
          isLast
        />
      </AppCard>

      {/* 2. Notifications Section */}
      <SectionHeader
        title="Notifications"
        subtitle="Best-effort local reminders scheduled on your device"
      />
      <AppCard variant="outlined" style={styles.groupCard}>
        {/* Renewal Reminders Toggle */}
        <SettingRow
          icon={<Bell size={18} color={COLORS.primary} />}
          title="Renewal reminders"
          subtitle="Get notified before your subscriptions renew."
          rightElement={
            <Switch
              value={settings.remindersEnabled}
              disabled={reconciling}
              onValueChange={(value) => {
                void setRemindersEnabled(value);
              }}
              trackColor={{ false: COLORS.border, true: COLORS.lightPurple }}
              thumbColor={
                settings.remindersEnabled ? COLORS.primary : COLORS.white
              }
              accessibilityLabel="Renewal reminders"
            />
          }
        />

        {/* Permission Status Row */}
        <SettingRow
          icon={<ShieldCheck size={18} color={COLORS.primary} />}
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

        {/* Notification Time Row */}
        <SettingRow
          icon={<Clock size={18} color={COLORS.primary} />}
          title="Notification time"
          subtitle="Local device time for scheduled renewal alerts"
          badgeText="9:00 AM"
          isLast={permission.granted}
        />

        {/* Manage Notification Permissions Action */}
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
              leftIcon={<ExternalLink size={16} color={COLORS.primary} />}
              accessibilityLabel="Manage notification permissions"
            />
          </View>
        ) : null}
      </AppCard>

      {/* Default Reminder Timing Card */}
      <AppCard variant="outlined" style={styles.timingCard}>
        <AppText variant="body" weight="semibold">
          Default reminder timing
        </AppText>
        <AppText
          variant="caption"
          color={COLORS.textSecondary}
          style={styles.timingDescription}
        >
          Default lead time for new subscriptions. Existing per-subscription
          reminder preferences take precedence over this default.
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
                style={[styles.chip, selected && styles.chipSelected]}
              >
                <AppText
                  variant="bodySmall"
                  weight={selected ? 'semibold' : 'regular'}
                  color={selected ? COLORS.primary : COLORS.textPrimary}
                >
                  {option.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </AppCard>

      {/* Non-blocking Notification Warning Banner */}
      {warningMessage ? (
        <View style={styles.warningBanner} accessibilityRole="alert">
          <AlertCircle size={18} color={COLORS.warning} />
          <AppText
            variant="caption"
            color={COLORS.textPrimary}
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
      <AppCard variant="outlined" style={styles.dataCard}>
        {/* Export Subscriptions to CSV */}
        <View style={styles.dataActionBlock}>
          <View style={styles.dataHeaderRow}>
            <View style={styles.settingIconBox}>
              <Download size={18} color={COLORS.primary} />
            </View>
            <View style={styles.settingContent}>
              <AppText variant="body" weight="semibold">
                Export subscriptions
              </AppText>
              <AppText variant="caption" color={COLORS.textSecondary}>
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
            disabled={exportingCsv || deletingData}
            leftIcon={<Download size={16} color={COLORS.primary} />}
            accessibilityLabel="Export subscriptions"
          />
        </View>

        <View style={styles.dataDivider} />

        {/* Delete All Local Data */}
        <View style={styles.dataActionBlock}>
          <View style={styles.dataHeaderRow}>
            <View style={styles.dangerIconBox}>
              <Trash2 size={18} color={COLORS.danger} />
            </View>
            <View style={styles.settingContent}>
              <AppText variant="body" weight="semibold" color={COLORS.danger}>
                Delete all local data
              </AppText>
              <AppText variant="caption" color={COLORS.textSecondary}>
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
            leftIcon={<Trash2 size={16} color={COLORS.white} />}
            accessibilityLabel="Delete all local data"
          />
        </View>
      </AppCard>

      {/* Data Management Feedback Banner */}
      {dataFeedback ? (
        <View
          style={[
            styles.feedbackBanner,
            dataFeedback.type === 'success' && styles.feedbackBannerSuccess,
            dataFeedback.type === 'warning' && styles.feedbackBannerWarning,
            dataFeedback.type === 'error' && styles.feedbackBannerError,
          ]}
          accessibilityRole="alert"
        >
          {dataFeedback.type === 'success' ? (
            <CheckCircle2 size={18} color={COLORS.success} />
          ) : (
            <AlertCircle
              size={18}
              color={
                dataFeedback.type === 'error' ? COLORS.danger : COLORS.warning
              }
            />
          )}
          <AppText
            variant="caption"
            color={COLORS.textPrimary}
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
          <AppCard variant="outlined" style={styles.groupCard}>
            <SettingRow
              icon={<Eye size={18} color={COLORS.primary} />}
              title="Sample preview data"
              subtitle="Toggle clearly labeled sample cards to inspect UI components"
              rightElement={
                <Switch
                  value={isPreviewMode}
                  onValueChange={togglePreviewMode}
                  trackColor={{ false: COLORS.border, true: COLORS.lightPurple }}
                  thumbColor={isPreviewMode ? COLORS.primary : COLORS.white}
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
      <AppCard variant="outlined" style={styles.groupCard}>
        <View style={styles.brandBannerRow}>
          <SubTrackLogo variant="horizontal" size={34} />
          <View style={styles.badge}>
            <AppText variant="caption" weight="semibold" color={COLORS.primary}>
              v{APP_CONFIG.version}
            </AppText>
          </View>
        </View>
        <SettingRow
          icon={<Info size={18} color={COLORS.primary} />}
          title="App name & version"
          subtitle={`${APP_CONFIG.name} • v${APP_CONFIG.version}`}
          badgeText={`v${APP_CONFIG.version}`}
        />
        <SettingRow
          icon={<ShieldCheck size={18} color={COLORS.primary} />}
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
          icon={<HelpCircle size={18} color={COLORS.primary} />}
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
              ? COLORS.lightPurple
              : COLORS.warningLight
          }
          badgeColor={
            LEGAL_AND_SUPPORT_CONFIG.supportEmail ||
            LEGAL_AND_SUPPORT_CONFIG.supportUrl
              ? COLORS.primary
              : COLORS.warning
          }
          onPress={() => {
            void handleSupportPress();
          }}
          accessibilityLabel="Support and Contact"
        />
        <SettingRow
          icon={<Code2 size={18} color={COLORS.primary} />}
          title="Open-source licenses"
          subtitle="Third-party packages & open-source attributions"
          badgeText={`${LEGAL_AND_SUPPORT_CONFIG.openSourceLicensesSummary.length} packages`}
          onPress={handleLicensesPress}
          accessibilityLabel="Open-source licenses"
          isLast
        />
      </AppCard>

      {/* Expandable In-App About Details Panel */}
      {activeAboutPanel === 'privacy' ? (
        <AppCard variant="surface" style={styles.aboutDetailCard}>
          <AppText variant="body" weight="semibold" style={styles.aboutTitle}>
            Offline-First Privacy Summary
          </AppText>
          <AppText variant="caption" color={COLORS.textSecondary}>
            {LEGAL_AND_SUPPORT_CONFIG.offlinePrivacySummary}
          </AppText>
          {!LEGAL_AND_SUPPORT_CONFIG.privacyPolicyUrl ? (
            <View style={styles.releaseBlockerNote}>
              <AppText variant="caption" weight="semibold" color={COLORS.warning}>
                {LEGAL_AND_SUPPORT_CONFIG.releaseBlockerNotice}
              </AppText>
            </View>
          ) : null}
        </AppCard>
      ) : null}

      {activeAboutPanel === 'support' ? (
        <AppCard variant="surface" style={styles.aboutDetailCard}>
          <AppText variant="body" weight="semibold" style={styles.aboutTitle}>
            Support & Contact Configuration
          </AppText>
          <AppText variant="caption" color={COLORS.textSecondary}>
            No external support email or URL has been configured for this build
            yet. Before submitting SubTrack to Google Play Store or Apple App
            Store, set a verified production support email or support URL in
            src/constants/app.ts (LEGAL_AND_SUPPORT_CONFIG).
          </AppText>
        </AppCard>
      ) : null}

      {activeAboutPanel === 'licenses' ? (
        <AppCard variant="surface" style={styles.aboutDetailCard}>
          <AppText variant="body" weight="semibold" style={styles.aboutTitle}>
            Open-Source Software Notices
          </AppText>
          <View style={styles.licensesList}>
            {LEGAL_AND_SUPPORT_CONFIG.openSourceLicensesSummary.map((pkg) => (
              <View key={pkg.name} style={styles.licenseItem}>
                <View style={styles.licenseHeaderRow}>
                  <AppText variant="bodySmall" weight="semibold">
                    {pkg.name}
                  </AppText>
                  <View style={styles.badge}>
                    <AppText
                      variant="caption"
                      weight="semibold"
                      color={COLORS.primary}
                    >
                      {pkg.license}
                    </AppText>
                  </View>
                </View>
                <AppText variant="caption" color={COLORS.textSecondary}>
                  {pkg.purpose}
                </AppText>
              </View>
            ))}
          </View>
        </AppCard>
      ) : null}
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
  brandBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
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
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: {
    backgroundColor: COLORS.lightPurple,
    borderColor: COLORS.primary,
  },
  managePermissionBlock: {
    paddingVertical: SPACING.sm,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.warningLight,
    borderWidth: 1,
    borderColor: COLORS.warning,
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
    backgroundColor: COLORS.border,
    marginVertical: SPACING.md,
  },
  dangerIconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.dangerLight,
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
  feedbackBannerSuccess: {
    backgroundColor: COLORS.successLight,
    borderColor: COLORS.success,
  },
  feedbackBannerWarning: {
    backgroundColor: COLORS.warningLight,
    borderColor: COLORS.warning,
  },
  feedbackBannerError: {
    backgroundColor: COLORS.dangerLight,
    borderColor: COLORS.danger,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: LAYOUT.minTouchTarget + 16,
    paddingVertical: SPACING.sm,
  },
  settingRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rowPressed: {
    opacity: 0.75,
  },
  settingIconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightPurple,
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
    paddingVertical: SPACING.xxs,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.lightPurple,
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
    backgroundColor: COLORS.warningLight,
  },
  licensesList: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  licenseItem: {
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 2,
  },
  licenseHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
