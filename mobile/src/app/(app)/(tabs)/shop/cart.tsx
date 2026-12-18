import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import { formatRupees } from '@/features/consultations/format';
import {
  MAX_QUANTITY_PER_LINE,
  amountForFreeShipping,
  useCart,
  useUpdateCartItem,
  type CartLine,
} from '@/features/shop/api';
import { ProductImage, QuantityStepper, TotalsCard } from '@/features/shop/ui';
import { errorMessage } from '@/lib/errors';
import { usePreferences } from '@/stores/preferences';
import { useSignedIn } from '@/stores/session';
import { colors } from '@/theme';

export default function CartScreen() {
  const { t, i18n } = useTranslation();
  const signedIn = useSignedIn();
  const logIn = usePreferences((s) => s.setGuest);
  const cart = useCart();
  const update = useUpdateCartItem();
  const header = <NavyHeader title={t('shop.cart.title')} />;

  if (!signedIn) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
        <EmptyState
          icon="bag-handle-outline"
          title={t('shop.cart.logIn')}
          actionLabel={t('shop.logInToBuy')}
          onAction={() => logIn(false)}
        />
      </Screen>
    );
  }
  if (cart.data === undefined) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
        {cart.isError ? (
          <ErrorState message={errorMessage(cart.error, t)} onRetry={() => void cart.refetch()} />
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

  const change = (line: CartLine, quantity: number) =>
    update.mutate(
      { productId: line.productId, quantity },
      { onError: (error) => showToast(errorMessage(error, t), 'error') },
    );

  const missing = amountForFreeShipping(data);
  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      refreshing={cart.isRefetching}
      onRefresh={() => void cart.refetch()}
      footer={
        <Button
          title={t('shop.cart.checkout', { amount: formatRupees(data.totalPaise, i18n.language) })}
          disabled={!data.canCheckout || update.isPending}
          onPress={() => router.push('/shop/checkout')}
        />
      }
    >
      <View style={styles.body}>
        {data.items.map((line) => (
          <Line
            key={line.productId}
            line={line}
            busy={update.isPending}
            onChange={(q) => change(line, q)}
          />
        ))}
        {!data.canCheckout && (
          <AppText size={13} color="error" weight="bold">
            {t('shop.cart.fixFirst')}
          </AppText>
        )}
        <TotalsCard
          subtotalPaise={data.subtotalPaise}
          shippingPaise={data.shippingPaise}
          taxPaise={data.taxPaise}
          totalPaise={data.totalPaise}
          note={
            missing !== null
              ? t('shop.cart.freeShippingHint', { amount: formatRupees(missing, i18n.language) })
              : null
          }
        />
      </View>
    </Screen>
  );
}

function Line({
  line,
  busy,
  onChange,
}: {
  line: CartLine;
  busy: boolean;
  onChange: (quantity: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const max = Math.min(MAX_QUANTITY_PER_LINE, Math.max(line.availableQuantity, line.quantity));
  return (
    <View style={[styles.line, !line.isAvailable && styles.lineProblem]}>
      <Pressable
        accessibilityRole="link"
        onPress={() =>
          router.push({ pathname: '/shop/product/[id]', params: { id: line.productId } })
        }
      >
        <ProductImage uri={line.imageUrl} size={72} />
      </Pressable>
      <View style={styles.flex}>
        <AppText weight="bold" color="ink" numberOfLines={2}>
          {lang === 'hi' ? line.nameHi : line.nameEn}
        </AppText>
        <AppText size={13} color="inkMuted">
          {t('shop.cart.each', { amount: formatRupees(line.unitPricePaise, lang) })}
        </AppText>
        {!line.isAvailable && (
          <AppText size={13} color="error" weight="bold">
            {line.availableQuantity === 0
              ? t('shop.outOfStock')
              : t('shop.onlyLeft', { count: line.availableQuantity })}
          </AppText>
        )}
        <View style={styles.lineBottom}>
          <QuantityStepper value={line.quantity} max={max} onChange={onChange} disabled={busy} />
          <AppText weight="bold" color="ink">
            {formatRupees(line.lineTotalPaise, lang)}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  line: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  lineProblem: { borderColor: colors.error },
  lineBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
});
