import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import { formatDateTime, formatRupees, formatSlotTime } from '@/features/consultations/format';
import { Gradient, SectionTitle, SerifText } from '@/features/home/ui';
import { PaymentStatusPill, usePaymentOutcomeToast } from '@/features/payments/ui';
import { usePayment } from '@/features/payments/usePayment';
import {
  cancellationFee,
  useBooking,
  useCancelBooking,
  useRebook,
  type PoojaBooking,
} from '@/features/pooja/api';
import { PoojaStatusPill } from '@/features/pooja/ui';
import { useCertificate } from '@/features/pooja/useCertificate';
import { showAlert } from '@/lib/alert';
import { formatDisplayDate, formatDisplayTime } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

const PAID_ACTIVE: readonly PoojaBooking['status'][] = ['advancePaid', 'fullyPaid', 'scheduled'];

export default function PoojaBookingScreen() {
  const { id, placed } = useLocalSearchParams<{ id: string; placed?: string }>();
  const { t } = useTranslation();
  const query = useBooking(id);
  const header = <NavyHeader title={t('pooja.booking.title')} />;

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
      <BookingDetail booking={query.data} justBooked={placed === '1'} />
    </Screen>
  );
}

function BookingDetail({ booking, justBooked }: { booking: PoojaBooking; justBooked: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const hi = lang === 'hi';
  const payment = usePayment('pooja');
  const showOutcome = usePaymentOutcomeToast();
  const cancel = useCancelBooking(booking.id);
  const rebook = useRebook(booking.id);
  const certificate = useCertificate(booking.id, booking.bookingNumber);
  const fee = cancellationFee(booking.paidPaise, booking.cancellationFeePercent);
  const paidActive = PAID_ACTIVE.includes(booking.status);
  const isFirstPayment = booking.paidPaise === 0;

  const pay = () =>
    payment
      .pay(booking.id)
      .then(showOutcome)
      .catch((error: unknown) => showToast(errorMessage(error, t), 'error'));

  const confirmCancel = () =>
    showAlert(
      t('pooja.booking.cancelTitle'),
      booking.paidPaise > 0
        ? t('pooja.booking.cancelConfirmPaid', {
            fee: formatRupees(fee, lang),
            refund: formatRupees(booking.paidPaise - fee, lang),
          })
        : t('pooja.booking.cancelConfirm'),
      [
        { text: t('pooja.booking.keep'), style: 'cancel' },
        {
          text: t('pooja.booking.cancel'),
          style: 'destructive',
          onPress: () =>
            cancel.mutate(null, {
              onSuccess: () => showToast(t('pooja.booking.cancelled')),
              onError: (error) => showToast(errorMessage(error, t), 'error'),
            }),
        },
      ],
    );

  const doRebook = () =>
    rebook.mutate(undefined, {
      onSuccess: (next) =>
        router.push({ pathname: '/pooja/bookings/[id]', params: { id: next.id } }),
      onError: (error) => showToast(errorMessage(error, t), 'error'),
    });

  return (
    <View style={styles.body}>
      {justBooked && booking.paidPaise > 0 && (
        <View style={styles.success} accessibilityRole="alert">
          <Ionicons name="checkmark-circle" size={28} color={colors.success} />
          <View style={styles.flex}>
            <AppText weight="bold" color="ink">
              {t('pooja.booking.bookedTitle')}
            </AppText>
            <AppText size={14} color="inkMuted">
              {t('pooja.booking.bookedBody')}
            </AppText>
          </View>
        </View>
      )}

      <View style={styles.hero}>
        <Gradient colors={[colors.indigo, colors.navy]} />
        <View style={styles.heroTop}>
          <Ionicons name="flame-outline" size={18} color={colors.gold} />
          <AppText size={13} color="gold" weight="bold" style={styles.flex}>
            {booking.bookingNumber}
          </AppText>
          <PoojaStatusPill status={booking.status} />
        </View>
        <SerifText size={22} color="ivory" accessibilityRole="header">
          {hi ? booking.poojaNameHi : booking.poojaNameEn}
        </SerifText>
        <AppText color="lavender">{hi ? booking.placeNameHi : booking.placeNameEn}</AppText>
        <AppText color="lavender">{t(`pooja.booking.statusLine.${booking.status}`)}</AppText>
      </View>

      <View style={styles.dateBox}>
        <Ionicons name="calendar-outline" size={22} color={colors.goldDeep} />
        <View style={styles.flex}>
          <AppText size={13} color="inkMuted">
            {t('pooja.booking.poojaDate')}
          </AppText>
          {booking.poojaDate ? (
            <>
              <AppText weight="bold" color="ink">
                {formatDisplayDate(booking.poojaDate, lang)}
              </AppText>
              {booking.muhuratText && (
                <AppText size={14} color="ink">
                  {t('pooja.booking.muhurat', { text: booking.muhuratText })}
                </AppText>
              )}
            </>
          ) : (
            <AppText weight="bold" color="ink">
              {t('pooja.booking.dateToBeSet')}
            </AppText>
          )}
          {!booking.poojaDate && booking.preferredDate && (
            <AppText size={13} color="inkMuted">
              {t('pooja.booking.preferred', {
                date: formatDisplayDate(booking.preferredDate, lang),
              })}
            </AppText>
          )}
        </View>
      </View>

      {booking.canPay && (
        <View style={styles.payBox}>
          {isFirstPayment && booking.expiresAt ? (
            <AppText size={14} color="warning">
              {t('pooja.booking.payBy', { time: formatSlotTime(booking.expiresAt, lang) })}
            </AppText>
          ) : (
            <AppText size={14} color="warning">
              {t('pooja.booking.balanceDue', {
                amount: formatRupees(booking.balancePaise, lang),
              })}
            </AppText>
          )}
          <Button
            title={
              isFirstPayment
                ? t('pooja.booking.payNow', {
                    amount: formatRupees(booking.nextPaymentPaise, lang),
                  })
                : t('pooja.booking.payBalance', {
                    amount: formatRupees(booking.nextPaymentPaise, lang),
                  })
            }
            loading={payment.paying}
            onPress={() => void pay()}
          />
        </View>
      )}

      <View style={styles.card}>
        <Row label={t('pooja.booking.price')} value={formatRupees(booking.pricePaise, lang)} />
        <Row label={t('pooja.booking.paid')} value={formatRupees(booking.paidPaise, lang)} />
        {booking.balancePaise > 0 && booking.paidPaise > 0 && (
          <Row
            label={t('pooja.booking.balance')}
            value={formatRupees(booking.balancePaise, lang)}
          />
        )}
        {(booking.status === 'cancelled' || booking.status === 'refunded') &&
          booking.cancellationFeePaise > 0 && (
            <Row
              label={t('pooja.booking.feeKept')}
              value={formatRupees(booking.cancellationFeePaise, lang)}
            />
          )}
        <Row label={t('pooja.booking.bookedOn')} value={formatDateTime(booking.createdAt, lang)} />
        {booking.sankalpText && (
          <Row label={t('pooja.booking.sankalp')} value={booking.sankalpText} />
        )}
        {booking.cancelReason && (
          <Row label={t('pooja.booking.reason')} value={booking.cancelReason} />
        )}
      </View>

      <SectionTitle>
        {t('pooja.booking.participants', { count: booking.participants.length })}
      </SectionTitle>
      <View style={styles.card}>
        {booking.participants.map((p, index) => (
          <View key={index} style={index > 0 ? styles.participantDivided : undefined}>
            <AppText weight="bold" color="ink">
              {p.name}
            </AppText>
            <AppText size={13} color="inkMuted">
              {t('pooja.booking.birth', {
                date: formatDisplayDate(p.dateOfBirth, lang),
                time: formatDisplayTime(p.birthTime, lang),
                place: p.birthPlace,
              })}
            </AppText>
            <AppText size={13} color="inkMuted">
              {t('pooja.booking.lineage', {
                father: p.fatherName,
                grandfather: p.grandfatherName,
                gotra: p.gotra,
              })}
            </AppText>
          </View>
        ))}
      </View>

      {booking.payments.length > 0 && (
        <>
          <SectionTitle>{t('pooja.booking.payments')}</SectionTitle>
          <View style={styles.card}>
            {booking.payments.map((p) => (
              <Pressable
                key={p.paymentId}
                accessibilityRole="button"
                onPress={() =>
                  router.push({ pathname: '/payments/[id]', params: { id: p.paymentId } })
                }
                style={styles.paymentRow}
              >
                <View style={styles.flex}>
                  <AppText size={14} weight="bold" color="ink">
                    {formatRupees(p.amountPaise, lang)}
                  </AppText>
                  {p.paidAt && (
                    <AppText size={12} color="inkMuted">
                      {formatDateTime(p.paidAt, lang)}
                    </AppText>
                  )}
                </View>
                <PaymentStatusPill status={p.status} />
                <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
              </Pressable>
            ))}
          </View>
        </>
      )}

      {booking.certificateAvailable && (
        <Button
          title={t('pooja.booking.certificate')}
          variant="secondary"
          loading={certificate.busy}
          onPress={() => void certificate.open()}
        />
      )}

      {booking.canRebook && (
        <Button
          title={t('pooja.booking.rebook')}
          variant="secondary"
          loading={rebook.isPending}
          onPress={doRebook}
        />
      )}

      {booking.canCancel && (
        <View style={styles.actions}>
          <Button
            title={t('pooja.booking.cancel')}
            variant="danger"
            loading={cancel.isPending}
            onPress={confirmCancel}
          />
          <AppText size={12} color="inkMuted">
            {booking.paidPaise > 0
              ? t('pooja.booking.cancelNotePaid', { percent: booking.cancellationFeePercent })
              : t('pooja.booking.cancelNote')}
          </AppText>
        </View>
      )}
      {!booking.canCancel && paidActive && (
        <Pressable accessibilityRole="link" onPress={() => router.navigate('/help')}>
          <AppText size={13} color="inkMuted">
            {t('pooja.booking.contactSupport')}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <AppText size={14} color="inkMuted" style={styles.rowLabel}>
        {label}
      </AppText>
      <AppText size={14} color="ink" weight="medium" style={styles.flex} selectable>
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
  success: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.successSoft,
  },
  dateBox: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.goldWash,
  },
  payBox: { gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.warningSoft },
  card: {
    gap: 10,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  participantDivided: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.rowDivider,
  },
  paymentRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row: { flexDirection: 'row', gap: 12 },
  rowLabel: { width: 110 },
  actions: { gap: 8 },
});
