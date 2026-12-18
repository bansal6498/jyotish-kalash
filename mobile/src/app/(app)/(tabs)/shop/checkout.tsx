import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { useAddresses, type Address } from '@/features/addresses/api';
import { formatRupees } from '@/features/consultations/format';
import { SectionTitle } from '@/features/home/ui';
import { usePaymentOutcomeToast } from '@/features/payments/ui';
import { usePayment } from '@/features/payments/usePayment';
import { useCart, useCreateOrder } from '@/features/shop/api';
import { AddressLines, TotalsCard } from '@/features/shop/ui';
import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

const NOTES_MAX = 500;

export default function CheckoutScreen() {
  const { t, i18n } = useTranslation();
  const cart = useCart();
  const addresses = useAddresses();
  const create = useCreateOrder();
  const payment = usePayment('shopOrder');
  const showOutcome = usePaymentOutcomeToast();
  const [choice, setChoice] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const header = <NavyHeader title={t('shop.checkout.title')} />;

  const list = addresses.data ?? [];
  const fallback = list.find((a) => a.isDefault) ?? list[0];
  const addressId = list.some((a) => a.id === choice) ? choice : (fallback?.id ?? null);

  if (cart.data === undefined || addresses.data === undefined) {
    const failed = cart.isError ? cart : addresses.isError ? addresses : null;
    return (
      <Screen header={header} scroll={false} edges={[]}>
        {failed ? (
          <ErrorState
            message={errorMessage(failed.error, t)}
            onRetry={() => void failed.refetch()}
          />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }
  const data = cart.data;
  if (data.items.length === 0) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
        <EmptyState
          icon="bag-handle-outline"
          title={t('shop.cart.empty')}
          actionLabel={t('shop.cart.browse')}
          onAction={() => router.navigate('/shop/products')}
        />
      </Screen>
    );
  }

  const busy = create.isPending || payment.paying;
  const submit = () => {
    if (!addressId) return;
    create.mutate(
      { addressId, notes: notes.trim() || null },
      {
        onSuccess: (order) => {
          const open = () =>
            router.replace({
              pathname: '/shop/orders/[id]',
              params: { id: order.id, placed: '1' },
            });
          // The order holds its prices for a while; pay straight away. Whatever happens, the
          // order screen shows where it stands and offers to pay again while it can.
          payment
            .pay(order.id)
            .then(showOutcome)
            .catch((error: unknown) => showToast(errorMessage(error, t), 'error'))
            .finally(open);
        },
        onError: (error) => {
          showToast(errorMessage(error, t), 'error');
          if (
            error instanceof ApiError &&
            (error.code === 'shop.insufficient_stock' || error.code === 'shop.product_unavailable')
          ) {
            void cart.refetch();
            router.back();
          }
        },
      },
    );
  };

  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      footer={
        <Button
          title={t('shop.checkout.pay', { amount: formatRupees(data.totalPaise, i18n.language) })}
          disabled={!addressId || !data.canCheckout}
          loading={busy}
          onPress={submit}
        />
      }
    >
      <View style={styles.body}>
        <SectionTitle>{t('shop.checkout.deliverTo')}</SectionTitle>
        {list.length === 0 && <AppText color="inkMuted">{t('shop.checkout.noAddress')}</AppText>}
        {list.map((a) => (
          <AddressOption
            key={a.id}
            address={a}
            selected={a.id === addressId}
            onPress={() => setChoice(a.id)}
          />
        ))}
        <Button
          title={t('shop.checkout.addAddress')}
          variant="secondary"
          onPress={() => router.push('/shop/address')}
        />

        <SectionTitle>{t('shop.checkout.items', { count: data.items.length })}</SectionTitle>
        <View style={styles.card}>
          {data.items.map((line) => (
            <View key={line.productId} style={styles.itemRow}>
              <AppText size={14} color="ink" style={styles.flex} numberOfLines={2}>
                {`${i18n.language === 'hi' ? line.nameHi : line.nameEn} × ${String(line.quantity)}`}
              </AppText>
              <AppText size={14} weight="bold" color="ink">
                {formatRupees(line.lineTotalPaise, i18n.language)}
              </AppText>
            </View>
          ))}
        </View>

        <TextField
          label={t('shop.checkout.notes')}
          optionalLabel={t('common.optional')}
          hint={t('shop.checkout.notesHint')}
          value={notes}
          onChangeText={setNotes}
          maxLength={NOTES_MAX}
          multiline
          numberOfLines={3}
          style={styles.notes}
        />

        <TotalsCard
          subtotalPaise={data.subtotalPaise}
          shippingPaise={data.shippingPaise}
          taxPaise={data.taxPaise}
          totalPaise={data.totalPaise}
        />
        <AppText size={12} color="inkMuted">
          {t('shop.checkout.policy')}
        </AppText>
      </View>
    </Screen>
  );
}

function AddressOption({
  address,
  selected,
  onPress,
}: {
  address: Address;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.address,
        selected && styles.addressSelected,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={22}
        color={selected ? colors.primary : colors.inkMuted}
      />
      <AddressLines address={address} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8 },
  address: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  addressSelected: { borderColor: colors.primary, borderWidth: 2, padding: 13 },
  card: {
    gap: 8,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  itemRow: { flexDirection: 'row', gap: 12 },
  notes: { minHeight: 72, textAlignVertical: 'top' },
});
