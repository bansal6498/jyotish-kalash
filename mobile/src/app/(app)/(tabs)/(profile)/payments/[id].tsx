import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { formatDateTime, formatRupees } from '@/features/consultations/format';
import { Gradient, SerifText } from '@/features/home/ui';
import { usePaymentDetail, type PaymentDetail } from '@/features/payments/api';
import { PaymentStatusPill, useRefundLine } from '@/features/payments/ui';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

export default function PaymentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const query = usePaymentDetail(id);
  const header = <NavyHeader title={t('payments.detailTitle')} />;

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
      <Detail detail={query.data} />
    </Screen>
  );
}

function Detail({ detail }: { detail: PaymentDetail }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { payment, receipt, refunds } = detail;
  const refundLine = useRefundLine(payment);

  return (
    <View style={styles.body}>
      <View style={styles.hero}>
        <Gradient colors={[colors.indigo, colors.navy]} />
        <View style={styles.heroTop}>
          <AppText size={13} color="gold" weight="bold" style={styles.flex}>
            {t(`payments.purpose.${payment.purposeType}`)}
          </AppText>
          <PaymentStatusPill status={payment.status} />
        </View>
        <SerifText size={28} color="ivory" accessibilityRole="header">
          {formatRupees(payment.amountPaise, lang)}
        </SerifText>
        <AppText color="lavender">{payment.description}</AppText>
        {refundLine && (
          <AppText size={14} weight="bold" color="gold">
            {refundLine}
          </AppText>
        )}
      </View>

      <View style={styles.card}>
        {payment.capturedAt ? (
          <Row label={t('payments.paidAt')} value={formatDateTime(payment.capturedAt, lang)} />
        ) : (
          <Row label={t('payments.startedAt')} value={formatDateTime(payment.createdAt, lang)} />
        )}
        {payment.method && (
          <Row label={t('payments.method')} value={payment.method.toUpperCase()} />
        )}
        {payment.invoiceNumber && (
          <Row label={t('payments.receiptNo')} value={payment.invoiceNumber} />
        )}
      </View>

      {receipt && (receipt.sellerName || receipt.gstin) && (
        <View style={styles.card}>
          <AppText weight="bold" color="ink">
            {t('payments.receipt')}
          </AppText>
          {receipt.sellerName && <Row label={t('payments.seller')} value={receipt.sellerName} />}
          {receipt.sellerAddress && <Row label="" value={receipt.sellerAddress} />}
          {receipt.gstin && <Row label={t('payments.gstin')} value={receipt.gstin} />}
        </View>
      )}

      {refunds.length > 0 && (
        <View style={styles.card}>
          <AppText weight="bold" color="ink">
            {t('payments.refunds')}
          </AppText>
          {refunds.map((r, i) => (
            <Row
              key={`${r.createdAt}-${String(i)}`}
              label={formatRupees(r.amountPaise, lang)}
              value={`${t(`payments.refundStatus.${r.status}`)} · ${formatDateTime(r.processedAt ?? r.createdAt, lang)}`}
            />
          ))}
        </View>
      )}

      {payment.purposeType === 'consultation' && (
        <Button
          title={t('payments.openBooking')}
          variant="secondary"
          onPress={() =>
            router.navigate({ pathname: '/consult/[id]', params: { id: payment.purposeId } })
          }
        />
      )}
      {payment.purposeType === 'shopOrder' && (
        <Button
          title={t('payments.openOrder')}
          variant="secondary"
          onPress={() =>
            router.navigate({ pathname: '/shop/orders/[id]', params: { id: payment.purposeId } })
          }
        />
      )}
      {payment.purposeType === 'pooja' && (
        <Button
          title={t('payments.openPooja')}
          variant="secondary"
          onPress={() =>
            router.navigate({ pathname: '/pooja/bookings/[id]', params: { id: payment.purposeId } })
          }
        />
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
});
