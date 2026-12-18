import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AppText } from '@/components/AppText';
import { NavyIconButton } from '@/components/NavyHeader';
import { formatDateTime, formatRupees } from '@/features/consultations/format';
import { useCart } from '@/features/shop/api';
import {
  JOURNEY,
  discountPercent,
  journeyIndex,
  type AddressSnapshot,
  type ProductListItem,
  type ShopOrder,
  type ShopOrderListItem,
  type ShopOrderStatus,
} from '@/features/shop/schemas';
import { WishlistHeart } from '@/features/wishlist/ui';
import { colors } from '@/theme';

/** Navy-header cart button with an item-count badge; opens the cart. */
export function CartHeaderButton() {
  const { t } = useTranslation();
  const cart = useCart();
  const count = cart.data?.items.reduce((sum, line) => sum + line.quantity, 0) ?? 0;
  return (
    <View>
      <NavyIconButton
        icon="bag-handle-outline"
        label={count > 0 ? t('shop.cart.titleCount', { count }) : t('shop.cart.title')}
        onPress={() => router.push('/shop/cart')}
      />
      {count > 0 && (
        <View style={cartStyles.badge} pointerEvents="none">
          <AppText size={11} weight="bold" color="night">
            {String(count)}
          </AppText>
        </View>
      )}
    </View>
  );
}

const cartStyles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const STATUS_TONES: Record<ShopOrderStatus, { bg: string; fg: string }> = {
  pendingPayment: { bg: colors.warningSoft, fg: colors.warning },
  paid: { bg: colors.goldWash, fg: colors.goldDeep },
  packed: { bg: colors.goldWash, fg: colors.goldDeep },
  shipped: { bg: '#EEEAF8', fg: '#5B47A0' },
  delivered: { bg: colors.successSoft, fg: colors.success },
  expired: { bg: colors.surfaceMuted, fg: colors.slate },
  cancelled: { bg: colors.surfaceMuted, fg: colors.slate },
  refunded: { bg: colors.errorSoft, fg: colors.error },
};

export function OrderStatusPill({ status }: { status: ShopOrderStatus }) {
  const { t } = useTranslation();
  const tone = STATUS_TONES[status];
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <AppText size={12} weight="bold" style={{ color: tone.fg }} numberOfLines={1}>
        {t(`shop.status.${status}`)}
      </AppText>
    </View>
  );
}

/** Square product photo, or a gold placeholder when there is none. */
export function ProductImage({ uri, size }: { uri: string | null; size: number }) {
  if (!uri) {
    return (
      <View style={[styles.placeholder, { width: size, height: size }]}>
        <Ionicons name="diamond-outline" size={size / 3} color={colors.gold} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={[styles.image, { width: size, height: size }]}
      accessibilityIgnoresInvertColors
    />
  );
}

/** "₹5,150  ₹6,000  14% off". */
export function PriceTag({
  pricePaise,
  mrpPaise,
  large,
}: {
  pricePaise: number;
  mrpPaise: number;
  large?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const off = discountPercent(pricePaise, mrpPaise);
  return (
    <View style={styles.priceRow}>
      <AppText size={large ? 22 : 15} weight="bold" color="ink">
        {formatRupees(pricePaise, i18n.language)}
      </AppText>
      {off !== null && (
        <>
          <AppText size={large ? 15 : 12} color="inkMuted" style={styles.strike}>
            {formatRupees(mrpPaise, i18n.language)}
          </AppText>
          <AppText size={large ? 14 : 12} weight="bold" color="success">
            {t('shop.percentOff', { percent: off })}
          </AppText>
        </>
      )}
    </View>
  );
}

/** Product tile for the catalogue grid. */
export function ProductCard({
  product,
  width,
  onPress,
}: {
  product: ProductListItem;
  width: number;
  onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const name = i18n.language === 'hi' ? product.nameHi : product.nameEn;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${formatRupees(product.pricePaise, i18n.language)}${product.inStock ? '' : `, ${t('shop.outOfStock')}`}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, { width }, pressed && styles.pressed]}
    >
      <View>
        <ProductImage uri={product.imageUrl} size={width - 2} />
        {product.isCertified && (
          <View style={styles.certified}>
            <Ionicons name="ribbon-outline" size={12} color={colors.goldDeep} />
            <AppText size={11} weight="bold" color="goldDeep">
              {t('shop.certified')}
            </AppText>
          </View>
        )}
        <View style={styles.heart}>
          <WishlistHeart kind="product" itemId={product.id} />
        </View>
      </View>
      <View style={styles.tileBody}>
        <AppText size={14} weight="medium" color="ink" numberOfLines={2}>
          {name}
        </AppText>
        <PriceTag pricePaise={product.pricePaise} mrpPaise={product.mrpPaise} />
        {!product.inStock && (
          <AppText size={12} weight="bold" color="error">
            {t('shop.outOfStock')}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}

/** − 2 + control for a quantity. */
export function QuantityStepper({
  value,
  max,
  onChange,
  disabled,
  min = 0,
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  /** Lowest value. At 0 (the cart), going below 1 removes the item and shows a bin icon. */
  min?: number;
}) {
  const removes = min === 0 && value <= 1;
  const atMin = min > 0 && value <= min;
  const { t } = useTranslation();
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={removes ? t('shop.cart.remove') : t('shop.less')}
        disabled={disabled === true || atMin}
        hitSlop={6}
        onPress={() => onChange(value - 1)}
        style={({ pressed }) => [
          styles.stepButton,
          (pressed || disabled === true || atMin) && styles.pressed,
        ]}
      >
        <Ionicons name={removes ? 'trash-outline' : 'remove'} size={18} color={colors.primary} />
      </Pressable>
      <AppText weight="bold" color="ink" style={styles.stepValue} accessibilityLiveRegion="polite">
        {String(value)}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('shop.more')}
        disabled={disabled === true || value >= max}
        hitSlop={6}
        onPress={() => onChange(value + 1)}
        style={({ pressed }) => [
          styles.stepButton,
          (pressed || disabled === true || value >= max) && styles.pressed,
        ]}
      >
        <Ionicons name="add" size={18} color={colors.primary} />
      </Pressable>
    </View>
  );
}

/** Subtotal, shipping, GST included and total. */
export function TotalsCard({
  subtotalPaise,
  shippingPaise,
  taxPaise,
  totalPaise,
  note,
}: {
  subtotalPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
  note?: string | null | undefined;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  return (
    <View style={styles.card}>
      <TotalRow label={t('shop.totals.subtotal')} value={formatRupees(subtotalPaise, lang)} />
      <TotalRow
        label={t('shop.totals.shipping')}
        value={shippingPaise === 0 ? t('shop.totals.free') : formatRupees(shippingPaise, lang)}
      />
      <View style={styles.divider} />
      <TotalRow label={t('shop.totals.total')} value={formatRupees(totalPaise, lang)} strong />
      <AppText size={12} color="inkMuted">
        {t('shop.totals.gstIncluded', { amount: formatRupees(taxPaise, lang) })}
      </AppText>
      {note ? (
        <AppText size={13} weight="bold" color="goldDeep">
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.totalRow}>
      <AppText
        size={strong ? 16 : 14}
        weight={strong ? 'bold' : 'regular'}
        color={strong ? 'ink' : 'inkMuted'}
        style={styles.flex}
      >
        {label}
      </AppText>
      <AppText size={strong ? 16 : 14} weight="bold" color="ink">
        {value}
      </AppText>
    </View>
  );
}

export function AddressLines({ address }: { address: AddressSnapshot }) {
  const parts = [
    address.line1,
    address.line2,
    address.landmark,
    `${address.city}, ${address.state} ${address.pincode}`,
  ].filter((p): p is string => Boolean(p));
  return (
    <View style={styles.flex}>
      <AppText size={14} weight="bold" color="ink">
        {address.name}
      </AppText>
      <AppText size={14} color="inkMuted">
        {parts.join(', ')}
      </AppText>
      <AppText size={14} color="inkMuted">
        {address.phone}
      </AppText>
    </View>
  );
}

/** Paid → Packed → Shipped → Delivered, with the dates reached so far. */
export function OrderTracker({ order }: { order: ShopOrder }) {
  const { t, i18n } = useTranslation();
  const reached = journeyIndex(order.status);
  const at = (status: ShopOrderStatus) => order.timeline.find((s) => s.status === status)?.at;
  return (
    <View style={styles.card} accessibilityRole="list">
      {JOURNEY.map((step, index) => {
        const done = index <= reached;
        const when = at(step);
        return (
          <View key={step} style={styles.trackRow}>
            <View style={styles.trackRail}>
              <View style={[styles.dot, done && styles.dotDone]}>
                {done && <Ionicons name="checkmark" size={12} color={colors.ivory} />}
              </View>
              {index < JOURNEY.length - 1 && (
                <View style={[styles.rail, index < reached && styles.railDone]} />
              )}
            </View>
            <View style={[styles.flex, styles.trackText]}>
              <AppText
                size={14}
                weight={done ? 'bold' : 'regular'}
                color={done ? 'ink' : 'inkMuted'}
              >
                {t(`shop.status.${step}`)}
              </AppText>
              {when && (
                <AppText size={12} color="inkMuted">
                  {formatDateTime(when, i18n.language)}
                </AppText>
              )}
              {step === 'shipped' && done && order.trackingNumber && (
                <AppText size={13} color="ink" selectable>
                  {t('shop.order.trackingLine', {
                    courier: order.courier ?? '',
                    number: order.trackingNumber,
                  })}
                </AppText>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** One order in "My orders". */
export function OrderCard({ order, onPress }: { order: ShopOrderListItem; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const name = lang === 'hi' ? order.firstItemNameHi : order.firstItemNameEn;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.orderCard, pressed && styles.pressed]}
    >
      <ProductImage uri={order.imageUrl} size={56} />
      <View style={styles.flex}>
        <AppText weight="bold" color="ink" numberOfLines={1}>
          {order.itemCount > 1
            ? t('shop.orders.andMore', { name, count: order.itemCount - 1 })
            : name}
        </AppText>
        <AppText size={13} color="inkMuted">
          {`${order.orderNumber} · ${formatDateTime(order.createdAt, lang)}`}
        </AppText>
        <View style={styles.orderBottom}>
          <OrderStatusPill status={order.status} />
          <AppText weight="bold" color="ink">
            {formatRupees(order.totalPaise, lang)}
          </AppText>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, alignSelf: 'flex-start' },
  placeholder: {
    borderRadius: 16,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { borderRadius: 16, backgroundColor: colors.surfaceMuted },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 6 },
  strike: { textDecorationLine: 'line-through' },
  tile: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
  },
  heart: { position: 'absolute', top: 8, right: 8 },
  tileBody: { padding: 10, gap: 4 },
  certified: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.goldWash,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  stepButton: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 24, textAlign: 'center' },
  card: {
    gap: 8,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  divider: { height: 1, backgroundColor: colors.rowDivider },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  trackRow: { flexDirection: 'row', gap: 12 },
  trackRail: { alignItems: 'center', width: 20 },
  trackText: { paddingBottom: 14 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: { backgroundColor: colors.success, borderColor: colors.success },
  rail: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2 },
  railDone: { backgroundColor: colors.success },
  orderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  orderBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
});
