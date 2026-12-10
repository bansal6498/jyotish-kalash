import { Ionicons } from '@expo/vector-icons';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { showToast } from '@/components/Toast';
import { askForPushAfterBooking } from '@/features/notifications/askForPush';
import { formatDateTime, formatRupees } from '@/features/consultations/format';
import {
  refundState,
  type Payment,
  type PaymentStatus,
  type PurposePayment,
} from '@/features/payments/api';
import type { PaymentOutcome } from '@/features/payments/usePayment';
import { colors } from '@/theme';

const STATUS_TONES: Record<PaymentStatus, { bg: string; fg: string }> = {
  created: { bg: colors.surfaceMuted, fg: colors.slate },
  authorized: { bg: colors.warningSoft, fg: colors.warning },
  captured: { bg: colors.successSoft, fg: colors.success },
  failed: { bg: colors.errorSoft, fg: colors.error },
  refunded: { bg: colors.goldWash, fg: colors.goldDeep },
  partiallyRefunded: { bg: colors.goldWash, fg: colors.goldDeep },
};

export function PaymentStatusPill({ status }: { status: PaymentStatus }) {
  const { t } = useTranslation();
  const tone = STATUS_TONES[status];
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <AppText size={12} weight="bold" style={{ color: tone.fg }} numberOfLines={1}>
        {t(`payments.status.${status}`)}
      </AppText>
    </View>
  );
}

/** "Refund on its way…" / "Refunded ₹500" / nothing. */
export function useRefundLine(
  payment: Pick<PurposePayment, 'refundedPaise' | 'refundPending' | 'amountPaise'>,
): string | null {
  const { t, i18n } = useTranslation();
  const state = refundState(payment);
  const amount = formatRupees(payment.refundedPaise, i18n.language);
  if (state === 'pending') return t('payments.refundPending');
  if (state === 'full') return t('payments.refundedFull', { amount });
  if (state === 'partial')
    return t('payments.refundedPart', {
      amount,
      total: formatRupees(payment.amountPaise, i18n.language),
    });
  return null;
}

/** Toast for how a payment attempt ended. */
export function usePaymentOutcomeToast() {
  const { t } = useTranslation();
  return useCallback(
    (outcome: PaymentOutcome) => {
      // Paid, but the purchase could not be kept (e.g. the slot was taken): the API refunds.
      if (outcome.kind === 'paid') {
        const refunded = refundState(outcome.detail.payment) !== null;
        showToast(refunded ? t('payments.paidRefunded') : t('payments.paid'));
        // Reminders and the Meet link arrive as notifications: ask once, now that there is a booking.
        if (!refunded) void askForPushAfterBooking();
      } else if (outcome.kind === 'pending') showToast(t('payments.pending'));
      else if (outcome.kind === 'unavailable') showToast(t('payments.unavailable'), 'error');
      else showToast(t('payments.notCompleted'), 'error');
    },
    [t],
  );
}

/** One payment in the history list. */
export function PaymentCard({ payment, onPress }: { payment: Payment; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const refund = useRefundLine(payment);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <View style={styles.icon}>
          <Ionicons name="receipt-outline" size={18} color={colors.goldDeep} />
        </View>
        <View style={styles.flex}>
          <AppText weight="bold" color="ink" numberOfLines={1}>
            {payment.description}
          </AppText>
          <AppText size={14} color="inkMuted">
            {`${t(`payments.purpose.${payment.purposeType}`)} · ${formatDateTime(payment.capturedAt ?? payment.createdAt, i18n.language)}`}
          </AppText>
        </View>
        <PaymentStatusPill status={payment.status} />
      </View>
      <View style={styles.cardBottom}>
        <AppText size={13} color="goldDeep" weight="bold" style={styles.flex} numberOfLines={2}>
          {refund ?? payment.invoiceNumber ?? ''}
        </AppText>
        <AppText size={14} color="ink" weight="bold">
          {formatRupees(payment.amountPaise, i18n.language)}
        </AppText>
        <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    gap: 10,
  },
  pressed: { opacity: 0.85 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.rowDivider,
  },
});
