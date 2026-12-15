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
import { isPaid } from '@/features/payments/api';
import { PaymentStatusPill, usePaymentOutcomeToast, useRefundLine } from '@/features/payments/ui';
import { usePayment } from '@/features/payments/usePayment';
import { journeyIndex, useCancelOrder, useOrder, type ShopOrder } from '@/features/shop/api';
import {
  AddressLines,
  OrderStatusPill,
  OrderTracker,
  ProductImage,
  TotalsCard,
} from '@/features/shop/ui';
import { useInvoice } from '@/features/shop/useInvoice';
import { showAlert } from '@/lib/alert';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

export default function OrderDetailScreen() {
  const { id, placed } = useLocalSearchParams<{ id: string; placed?: string }>();
  const { t } = useTranslation();
  const query = useOrder(id);
  const header = <NavyHeader title={t('shop.order.title')} />;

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
      <OrderDetail order={query.data} justPlaced={placed === '1'} />
    </Screen>
  );
}

function OrderDetail({ order, justPlaced }: { order: ShopOrder; justPlaced: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const cancel = useCancelOrder(order.id);
  const payment = usePayment('shopOrder');
  const showOutcome = usePaymentOutcomeToast();
  const invoice = useInvoice(order.id, order.invoiceNumber);
  const paid = order.payment != null && isPaid(order.payment.status);
  const onJourney = journeyIndex(order.status) >= 0;

  const pay = () =>
    payment
      .pay(order.id)
      .then(showOutcome)
      .catch((error: unknown) => showToast(errorMessage(error, t), 'error'));

  const confirmCancel = () =>
    showAlert(
      t('shop.order.cancelTitle'),
      paid ? t('shop.order.cancelConfirmPaid') : t('shop.order.cancelConfirm'),
      [
        { text: t('shop.order.keep'), style: 'cancel' },
        {
          text: t('shop.order.cancel'),
          style: 'destructive',
          onPress: () =>
            cancel.mutate(null, {
              onSuccess: () => showToast(t('shop.order.cancelled')),
              onError: (error) => showToast(errorMessage(error, t), 'error'),
            }),
        },
      ],
    );

  return (
    <View style={styles.body}>
      {justPlaced && paid && order.status === 'paid' && (
        <View style={styles.success} accessibilityRole="alert">
          <Ionicons name="checkmark-circle" size={28} color={colors.success} />
          <View style={styles.flex}>
            <AppText weight="bold" color="ink">
              {t('shop.order.placedTitle')}
            </AppText>
            <AppText size={14} color="inkMuted">
              {t('shop.order.placedBody')}
            </AppText>
          </View>
        </View>
      )}
      <View style={styles.hero}>
        <Gradient colors={[colors.indigo, colors.navy]} />
        <View style={styles.heroTop}>
          <Ionicons name="bag-handle-outline" size={18} color={colors.gold} />
          <AppText size={13} color="gold" weight="bold" style={styles.flex}>
            {order.orderNumber}
          </AppText>
          <OrderStatusPill status={order.status} />
        </View>
        <SerifText size={22} color="ivory" accessibilityRole="header">
          {formatRupees(order.totalPaise, lang)}
        </SerifText>
        <AppText color="lavender">
          {t('shop.order.placed', { when: formatDateTime(order.createdAt, lang) })}
        </AppText>
        <AppText color="lavender">{t(`shop.order.statusLine.${order.status}`)}</AppText>
      </View>

      {order.canPay && (
        <View style={styles.payBox}>
          {order.expiresAt && (
            <AppText size={14} color="warning">
              {t('shop.order.payBy', { time: formatSlotTime(order.expiresAt, lang) })}
            </AppText>
          )}
          <Button
            title={t('shop.order.payNow', { amount: formatRupees(order.totalPaise, lang) })}
            loading={payment.paying}
            onPress={() => void pay()}
          />
        </View>
      )}

      {onJourney && <OrderTracker order={order} />}

      <SectionTitle>{t('shop.order.items')}</SectionTitle>
      <View style={styles.card}>
        {order.items.map((item) => (
          <Pressable
            key={item.productId}
            accessibilityRole="link"
            onPress={() =>
              router.push({ pathname: '/shop/product/[id]', params: { id: item.productId } })
            }
            style={styles.item}
          >
            <ProductImage uri={item.imageUrl} size={48} />
            <View style={styles.flex}>
              <AppText size={14} weight="medium" color="ink" numberOfLines={2}>
                {lang === 'hi' ? item.nameHi : item.nameEn}
              </AppText>
              <AppText size={13} color="inkMuted">
                {`${String(item.quantity)} × ${formatRupees(item.unitPricePaise, lang)}`}
              </AppText>
            </View>
            <AppText size={14} weight="bold" color="ink">
              {formatRupees(item.lineTotalPaise, lang)}
            </AppText>
          </Pressable>
        ))}
      </View>

      <TotalsCard
        subtotalPaise={order.subtotalPaise}
        shippingPaise={order.shippingPaise}
        taxPaise={order.taxPaise}
        totalPaise={order.totalPaise}
      />

      {order.address && (
        <>
          <SectionTitle>{t('shop.order.deliverTo')}</SectionTitle>
          <View style={styles.card}>
            <AddressLines address={order.address} />
          </View>
        </>
      )}

      <View style={styles.card}>
        {order.payment && <PaymentRow payment={order.payment} />}
        {order.notes && <Row label={t('shop.order.notes')} value={order.notes} />}
        {order.cancelReason && <Row label={t('shop.order.reason')} value={order.cancelReason} />}
        {order.invoiceNumber && (
          <Row label={t('shop.order.invoiceNumber')} value={order.invoiceNumber} />
        )}
      </View>

      {order.invoiceNumber && (
        <Button
          title={t('shop.order.invoice')}
          variant="secondary"
          loading={invoice.busy}
          onPress={() => void invoice.open()}
        />
      )}

      {order.canCancel && (
        <View style={styles.actions}>
          <Button
            title={t('shop.order.cancel')}
            variant="danger"
            loading={cancel.isPending}
            onPress={confirmCancel}
          />
          <AppText size={12} color="inkMuted">
            {paid ? t('shop.order.cancelNotePaid') : t('shop.order.cancelNote')}
          </AppText>
        </View>
      )}
    </View>
  );
}

function PaymentRow({ payment }: { payment: NonNullable<ShopOrder['payment']> }) {
  const { t } = useTranslation();
  const refund = useRefundLine(payment);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/payments/[id]', params: { id: payment.id } })}
      style={styles.row}
    >
      <AppText size={14} color="inkMuted" style={styles.rowLabel}>
        {t('shop.order.payment')}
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
  payBox: { gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.warningSoft },
  card: {
    gap: 10,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  paymentValue: { alignItems: 'flex-start', gap: 4 },
  row: { flexDirection: 'row', gap: 12 },
  rowLabel: { width: 110 },
  actions: { gap: 8 },
});
