import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import { useBooking, useCancelBooking, type Booking } from '@/features/consultations/api';
import {
  canJoin,
  formatDateTime,
  formatLongDate,
  formatRupees,
  formatSlotTime,
} from '@/features/consultations/format';
import { ModeIcon, StatusPill, useCountdownLabel } from '@/features/consultations/ui';
import { Gradient, SerifText } from '@/features/home/ui';
import { isPaid } from '@/features/payments/api';
import { PaymentStatusPill, usePaymentOutcomeToast, useRefundLine } from '@/features/payments/ui';
import { usePayment } from '@/features/payments/usePayment';
import { errorMessage } from '@/lib/errors';
import { useNow } from '@/lib/useNow';
import { colors } from '@/theme';
import { showAlert } from '@/lib/alert';

export default function ConsultationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const query = useBooking(id);
  const header = <NavyHeader title={t('consult.detailTitle')} />;

  if (query.data === undefined) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
        {query.isError ? (
          <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }
  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      <BookingDetail booking={query.data} />
    </Screen>
  );
}

function BookingDetail({ booking }: { booking: Booking }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const now = useNow();
  const countdown = useCountdownLabel(booking, now);
  const cancel = useCancelBooking(booking.id);
  const joinable = canJoin(booking, now);
  const upcoming = booking.status === 'confirmed' || booking.status === 'pendingPayment';
  const payment = usePayment('consultation');
  const showOutcome = usePaymentOutcomeToast();
  const paid = booking.payment != null && isPaid(booking.payment.status);

  const pay = () =>
    payment
      .pay(booking.id)
      .then(showOutcome)
      .catch((error: unknown) => showToast(errorMessage(error, t), 'error'));

  const join = () => {
    if (!booking.meetLink) return;
    Linking.openURL(booking.meetLink).catch(() => showToast(t('consult.joinFailed'), 'error'));
  };

  const confirmCancel = () =>
    showAlert(
      t('consult.cancelTitle'),
      paid ? t('consult.cancelConfirmPaid') : t('consult.cancelConfirm'),
      [
        { text: t('consult.keep'), style: 'cancel' },
        {
          text: t('consult.cancelBooking'),
          style: 'destructive',
          onPress: () =>
            cancel.mutate(null, {
              onSuccess: () => showToast(t('consult.cancelled')),
              onError: (error) => showToast(errorMessage(error, t), 'error'),
            }),
        },
      ],
    );

  return (
    <View style={styles.body}>
      <View style={styles.hero}>
        <Gradient colors={[colors.indigo, colors.navy]} />
        <View style={styles.heroTop}>
          <ModeIcon mode={booking.mode} color={colors.gold} />
          <AppText size={13} color="gold" weight="bold" style={styles.flex}>
            {t(`consult.mode.${booking.mode}`)}
          </AppText>
          <StatusPill status={booking.status} />
        </View>
        <SerifText size={22} color="ivory" accessibilityRole="header">
          {lang === 'hi' ? booking.type.nameHi : booking.type.nameEn}
        </SerifText>
        <AppText color="ivory">{formatLongDate(booking.startAt, lang)}</AppText>
        <AppText color="lavender">
          {`${formatSlotTime(booking.startAt, lang)} – ${formatSlotTime(booking.endAt, lang)} ${t('consult.ist')}`}
        </AppText>
        {countdown && (
          <View style={styles.countdown}>
            <Ionicons name="time-outline" size={16} color={colors.gold} />
            <AppText size={14} weight="bold" color="gold">
              {countdown}
            </AppText>
          </View>
        )}
      </View>

      {booking.status === 'confirmed' && (
        <View style={styles.meet}>
          {joinable ? (
            <Button title={t('consult.join')} onPress={join} />
          ) : (
            <View style={styles.meetRow}>
              <Ionicons name="videocam-outline" size={20} color={colors.goldDeep} />
              <AppText size={14} color="inkMuted" style={styles.flex}>
                {booking.meetLink
                  ? t('consult.joinOpens', { time: formatDateTime(booking.joinOpensAt, lang) })
                  : t('consult.linkPending')}
              </AppText>
            </View>
          )}
        </View>
      )}

      {booking.status === 'pendingPayment' && (
        <View style={styles.payBox}>
          {booking.holdExpiresAt && (
            <AppText size={14} color="warning">
              {t('consult.holdNote', { time: formatSlotTime(booking.holdExpiresAt, lang) })}
            </AppText>
          )}
          <Button
            title={t('consult.payNow', { amount: formatRupees(booking.pricePaise, lang) })}
            loading={payment.paying}
            onPress={() => void pay()}
          />
        </View>
      )}

      <View style={styles.card}>
        <Row label={t('consult.review.number')} value={booking.bookingNumber} />
        <Row
          label={t('consult.review.astrologer')}
          value={lang === 'hi' ? booking.astrologerNameHi : booking.astrologerNameEn}
        />
        <Row
          label={t('consult.review.duration')}
          value={t('consult.minutes', { count: booking.type.durationMinutes })}
        />
        <Row label={t('consult.review.price')} value={formatRupees(booking.pricePaise, lang)} />
        {booking.payment && <PaymentRow payment={booking.payment} />}
        <Row
          label={t('consult.review.profile')}
          value={booking.birthProfile?.name ?? t('consult.noProfile')}
        />
        {booking.question && <Row label={t('consult.review.question')} value={booking.question} />}
        {booking.status === 'cancelled' && booking.cancelledAt && (
          <Row
            label={t('consult.review.cancelledAt')}
            value={formatDateTime(booking.cancelledAt, lang)}
          />
        )}
        {booking.cancelReason && (
          <Row label={t('consult.review.reason')} value={booking.cancelReason} />
        )}
      </View>

      {upcoming && (
        <View style={styles.actions}>
          {booking.status === 'confirmed' && (
            <>
              <Button
                title={t('consult.reschedule')}
                variant="secondary"
                disabled={!booking.canReschedule}
                onPress={() =>
                  router.push({ pathname: '/consult/reschedule/[id]', params: { id: booking.id } })
                }
              />
              <AppText size={12} color="inkMuted">
                {booking.canReschedule
                  ? t('consult.rescheduleUntil', {
                      time: formatDateTime(booking.rescheduleUntil, lang),
                      count: booking.reschedulesLeft,
                    })
                  : booking.reschedulesLeft === 0
                    ? t('consult.errors.reschedule_limit')
                    : t('consult.errors.reschedule_window_closed')}
              </AppText>
            </>
          )}
          <Button
            title={t('consult.cancelBooking')}
            variant="danger"
            disabled={!booking.canCancel}
            loading={cancel.isPending}
            onPress={confirmCancel}
          />
          <AppText size={12} color="inkMuted">
            {booking.canCancel
              ? booking.status === 'confirmed'
                ? t('consult.cancelUntil', { time: formatDateTime(booking.cancelUntil, lang) })
                : t('consult.cancelHold')
              : t('consult.errors.cancel_window_closed')}
          </AppText>
        </View>
      )}
    </View>
  );
}

function PaymentRow({ payment }: { payment: NonNullable<Booking['payment']> }) {
  const { t } = useTranslation();
  const refund = useRefundLine(payment);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/payments/[id]', params: { id: payment.id } })}
      style={styles.row}
    >
      <AppText size={14} color="inkMuted" style={styles.rowLabel}>
        {t('consult.review.payment')}
      </AppText>
      <View style={[styles.flex, styles.paymentValue]}>
        <PaymentStatusPill status={payment.status} />
        {refund && (
          <AppText size={13} color="inkMuted">
            {refund}
          </AppText>
        )}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
    </Pressable>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <AppText size={14} color="inkMuted" style={styles.rowLabel}>
        {label}
      </AppText>
      <AppText size={14} color="ink" weight="medium" style={styles.flex}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  hero: {
    borderRadius: 24,
    padding: 18,
    gap: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.35)',
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  countdown: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  meet: {
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  meetRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  payBox: { gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.warningSoft },
  paymentValue: { alignItems: 'flex-start', gap: 4 },
  card: {
    gap: 10,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row', gap: 12 },
  rowLabel: { width: 110 },
  actions: { gap: 8 },
});
