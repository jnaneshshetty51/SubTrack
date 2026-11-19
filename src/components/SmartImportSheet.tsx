import {
  CheckCircle2,
  ClipboardPaste,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { LAYOUT, RADIUS, SPACING } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import {
  ParsedReceiptResult,
  parseReceiptText,
  SAMPLE_RECEIPT_SMS,
} from '../services/receiptParser';
import { formatCategoryLabel, formatLocalCalendarDate } from '../utils';
import { AppButton } from './AppButton';
import { AppCard } from './AppCard';
import { AppInput } from './AppInput';
import { AppText } from './AppText';

export interface SmartImportSheetProps {
  visible: boolean;
  onClose: () => void;
  onApplyParsedReceipt: (parsed: ParsedReceiptResult) => void;
}

export function SmartImportSheet({
  visible,
  onClose,
  onApplyParsedReceipt,
}: SmartImportSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const [rawText, setRawText] = useState<string>('');

  const parsed = useMemo(() => parseReceiptText(rawText), [rawText]);
  const hasMatches = parsed.matchedFields.length > 0;

  const handleApply = () => {
    if (!hasMatches) return;
    onApplyParsedReceipt(parsed);
    setRawText('');
    onClose();
  };

  const handleClose = () => {
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={handleClose}
        >
          <Pressable
            style={[
              styles.sheet,
              { backgroundColor: colors.surfaceElevated },
            ]}
            onPress={() => undefined}
          >
            <View
              style={[styles.handle, { backgroundColor: colors.border }]}
            />

            <View style={styles.headerRow}>
              <View style={styles.headerTitleGroup}>
                <View
                  style={[
                    styles.headerIconBox,
                    { backgroundColor: colors.lightPurple },
                  ]}
                >
                  <Sparkles size={18} color={colors.primary} />
                </View>
                <View>
                  <AppText variant="subtitle" weight="bold">
                    Import from SMS or email
                  </AppText>
                  <View style={styles.privacyRow}>
                    <ShieldCheck size={12} color={colors.success} />
                    <AppText
                      variant="caption"
                      color={colors.success}
                      style={styles.privacyText}
                    >
                      100% on-device · Nothing leaves your phone
                    </AppText>
                  </View>
                </View>
              </View>

              <Pressable
                onPress={handleClose}
                accessibilityRole="button"
                accessibilityLabel="Close smart import"
                style={styles.closeBtn}
              >
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <AppInput
                label="Paste bank / UPI SMS or billing email"
                placeholder="e.g. HDFC Bank: Rs. 649.00 debited towards NETFLIX.COM Monthly AutoPay on 18-Nov-26..."
                value={rawText}
                onChangeText={setRawText}
                multiline
                numberOfLines={4}
                leftAdornment={
                  <ClipboardPaste size={18} color={colors.textTertiary} />
                }
                containerStyle={styles.inputContainer}
                accessibilityLabel="Paste SMS or email receipt text"
              />

              <View style={styles.helperActionsRow}>
                <Pressable
                  onPress={() => setRawText(SAMPLE_RECEIPT_SMS)}
                  accessibilityRole="button"
                  style={[
                    styles.samplePill,
                    { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <AppText
                    variant="caption"
                    weight="semibold"
                    color={colors.primary}
                  >
                    Try sample bank SMS
                  </AppText>
                </Pressable>

                {rawText.length > 0 ? (
                  <Pressable
                    onPress={() => setRawText('')}
                    accessibilityRole="button"
                    style={styles.clearLink}
                  >
                    <AppText
                      variant="caption"
                      weight="semibold"
                      color={colors.textSecondary}
                    >
                      Clear
                    </AppText>
                  </Pressable>
                ) : null}
              </View>

              {/* Live Extracted Preview */}
              {hasMatches ? (
                <AppCard variant="tinted" style={styles.previewCard}>
                  <View style={styles.previewHeader}>
                    <CheckCircle2 size={16} color={colors.success} />
                    <AppText
                      variant="caption"
                      weight="bold"
                      color={colors.textPrimary}
                      style={styles.previewHeaderText}
                    >
                      Detected details ({parsed.matchedFields.length} fields)
                    </AppText>
                  </View>

                  <View style={styles.previewGrid}>
                    {parsed.name ? (
                      <View style={styles.previewRow}>
                        <AppText variant="caption" color={colors.textSecondary}>
                          Service
                        </AppText>
                        <AppText variant="bodySmall" weight="semibold">
                          {parsed.name}
                        </AppText>
                      </View>
                    ) : null}

                    {parsed.amount ? (
                      <View style={styles.previewRow}>
                        <AppText variant="caption" color={colors.textSecondary}>
                          Amount
                        </AppText>
                        <AppText
                          variant="bodySmall"
                          weight="bold"
                          color={colors.primary}
                          numeric
                        >
                          ₹{parsed.amount}
                        </AppText>
                      </View>
                    ) : null}

                    {parsed.billingCycle ? (
                      <View style={styles.previewRow}>
                        <AppText variant="caption" color={colors.textSecondary}>
                          Billing cycle
                        </AppText>
                        <AppText
                          variant="bodySmall"
                          weight="semibold"
                          style={styles.capitalize}
                        >
                          {parsed.billingCycle}
                        </AppText>
                      </View>
                    ) : null}

                    {parsed.category ? (
                      <View style={styles.previewRow}>
                        <AppText variant="caption" color={colors.textSecondary}>
                          Category
                        </AppText>
                        <AppText variant="bodySmall" weight="semibold">
                          {formatCategoryLabel(parsed.category)}
                        </AppText>
                      </View>
                    ) : null}

                    {parsed.nextRenewalDate ? (
                      <View style={styles.previewRow}>
                        <AppText variant="caption" color={colors.textSecondary}>
                          Next renewal
                        </AppText>
                        <AppText variant="bodySmall" weight="semibold" numeric>
                          {formatLocalCalendarDate(parsed.nextRenewalDate)}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                </AppCard>
              ) : rawText.trim().length > 0 ? (
                <AppCard variant="outlined" style={styles.noMatchCard}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Could not detect an INR amount or subscription service yet.
                    Try pasting the full SMS or receipt sentence including the
                    merchant name and ₹ / Rs. amount.
                  </AppText>
                </AppCard>
              ) : null}

              <View style={styles.actionsBlock}>
                <AppButton
                  title="Fill subscription form"
                  onPress={handleApply}
                  variant="primary"
                  size="lg"
                  fullWidth
                  disabled={!hasMatches}
                  leftIcon={<Sparkles size={17} color={colors.white} />}
                />
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xxl,
    maxHeight: '88%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: RADIUS.full,
    alignSelf: 'center',
    marginBottom: SPACING.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: SPACING.sm,
  },
  headerIconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  privacyText: {
    marginLeft: 4,
  },
  closeBtn: {
    width: LAYOUT.minTouchTarget,
    height: LAYOUT.minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputContainer: {
    marginBottom: SPACING.xs,
  },
  helperActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  samplePill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  clearLink: {
    paddingHorizontal: SPACING.xs,
    paddingVertical: 6,
  },
  previewCard: {
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  previewHeaderText: {
    marginLeft: 6,
  },
  previewGrid: {
    gap: 6,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  capitalize: {
    textTransform: 'capitalize',
  },
  noMatchCard: {
    padding: SPACING.sm,
    marginBottom: SPACING.md,
  },
  actionsBlock: {
    marginTop: SPACING.xs,
  },
});
