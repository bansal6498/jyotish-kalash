import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Image,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import { SectionTitle } from '@/features/home/ui';
import {
  MAX_QUANTITY_PER_LINE,
  useAddToCart,
  useCart,
  useProduct,
  type Product,
} from '@/features/shop/api';
import { CartHeaderButton, PriceTag, ProductImage, QuantityStepper } from '@/features/shop/ui';
import { errorMessage } from '@/lib/errors';
import { WishlistHeaderButton } from '@/features/wishlist/ui';
import { usePreferences } from '@/stores/preferences';
import { useSignedIn } from '@/stores/session';
import { colors } from '@/theme';

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const query = useProduct(id);
  const signedIn = useSignedIn();
  const header = (
    <NavyHeader
      title={t('shop.productTitle')}
      right={
        <View style={styles.headerActions}>
          <WishlistHeaderButton kind="product" itemId={id} />
          {signedIn && <CartHeaderButton />}
        </View>
      }
    />
  );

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
    <ProductDetail
      product={query.data}
      header={header}
      refetch={() => void query.refetch()}
      refreshing={query.isRefetching}
    />
  );
}

function ProductDetail({
  product,
  header,
  refetch,
  refreshing,
}: {
  product: Product;
  header: React.ReactNode;
  refetch: () => void;
  refreshing: boolean;
}) {
  const { t, i18n } = useTranslation();
  const hi = i18n.language === 'hi';
  const signedIn = useSignedIn();
  const logIn = usePreferences((s) => s.setGuest);
  const cart = useCart();
  const add = useAddToCart();
  const inCart = cart.data?.items.find((l) => l.productId === product.id)?.quantity ?? 0;
  const max = Math.min(MAX_QUANTITY_PER_LINE, product.availableQuantity) - inCart;
  const [quantity, setQuantity] = useState(1);
  const inStock = product.availableQuantity > 0;

  const description = hi ? product.descriptionHi : product.descriptionEn;
  const benefits = hi ? product.benefitsHi : product.benefitsEn;

  const addToCart = (thenCheckout: boolean) =>
    add.mutate(
      { productId: product.id, quantity },
      {
        onSuccess: () => {
          if (thenCheckout) {
            router.push('/shop/cart');
            return;
          }
          showToast(t('shop.added'));
          setQuantity(1);
        },
        onError: (error) => {
          showToast(errorMessage(error, t), 'error');
          refetch();
        },
      },
    );

  const footer = !signedIn ? (
    <Button title={t('shop.logInToBuy')} onPress={() => logIn(false)} />
  ) : !inStock ? (
    <Button title={t('shop.outOfStock')} disabled />
  ) : max <= 0 ? (
    <Button title={t('shop.goToCart')} onPress={() => router.push('/shop/cart')} />
  ) : (
    <View style={styles.footer}>
      <QuantityStepper
        value={quantity}
        min={1}
        max={max}
        onChange={(v) => setQuantity(Math.max(1, Math.min(v, max)))}
        disabled={add.isPending}
      />
      <View style={styles.flex}>
        <Button
          title={t('shop.addToCart')}
          variant="secondary"
          loading={add.isPending}
          onPress={() => addToCart(false)}
        />
      </View>
      <View style={styles.flex}>
        <Button title={t('shop.buyNow')} disabled={add.isPending} onPress={() => addToCart(true)} />
      </View>
    </View>
  );

  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      footer={footer}
      refreshing={refreshing}
      onRefresh={refetch}
    >
      <View style={styles.body}>
        <Gallery images={product.images} />
        <View style={styles.titleBlock}>
          <AppText size={20} weight="bold" color="ink" accessibilityRole="header">
            {hi ? product.nameHi : product.nameEn}
          </AppText>
          <PriceTag pricePaise={product.pricePaise} mrpPaise={product.mrpPaise} large />
          <AppText size={12} color="inkMuted">
            {t('shop.inclusiveOfTaxes')}
          </AppText>
          <AppText size={14} weight="bold" color={inStock ? 'success' : 'error'}>
            {!inStock
              ? t('shop.outOfStock')
              : product.availableQuantity <= 3
                ? t('shop.onlyLeft', { count: product.availableQuantity })
                : t('shop.inStock')}
          </AppText>
          {inCart > 0 && (
            <AppText size={13} color="goldDeep" weight="bold">
              {t('shop.inCart', { count: inCart })}
            </AppText>
          )}
        </View>

        {product.isCertified && (
          <View style={styles.certified}>
            <Ionicons name="ribbon-outline" size={20} color={colors.goldDeep} />
            <View style={styles.flex}>
              <AppText size={14} weight="bold" color="ink">
                {t('shop.certifiedLong')}
              </AppText>
              {product.certificateInfo && (
                <AppText size={13} color="inkMuted">
                  {product.certificateInfo}
                </AppText>
              )}
            </View>
          </View>
        )}

        {description && (
          <>
            <SectionTitle>{t('shop.description')}</SectionTitle>
            <AppText color="ink">{description}</AppText>
          </>
        )}
        {benefits && (
          <>
            <SectionTitle>{t('shop.benefits')}</SectionTitle>
            <AppText color="ink">{benefits}</AppText>
          </>
        )}

        <View style={styles.facts}>
          <Fact label={t('shop.sku')} value={product.sku} />
          {product.weightGrams > 0 && (
            <Fact
              label={t('shop.weight')}
              value={t('shop.grams', { count: product.weightGrams })}
            />
          )}
          <Fact label={t('shop.deliveryLabel')} value={t('shop.deliveryNote')} />
          <Fact label={t('shop.cancelLabel')} value={t('shop.cancelNote')} />
        </View>
      </View>
    </Screen>
  );
}

/** Swipeable photos with page dots. */
function Gallery({ images }: { images: string[] }) {
  const { t } = useTranslation();
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 &&
        (images.length === 0 ? (
          <ProductImage uri={null} size={width} />
        ) : (
          <FlatList
            data={images}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(uri) => uri}
            onMomentumScrollEnd={onScroll}
            renderItem={({ item, index: i }) => (
              <Image
                source={{ uri: item }}
                style={[styles.photo, { width, height: width }]}
                accessibilityLabel={t('shop.photo', { index: i + 1, count: images.length })}
              />
            )}
          />
        ))}
      {images.length > 1 && (
        <View style={styles.dots}>
          {images.map((uri, i) => (
            <View key={uri} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      )}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <AppText size={14} color="inkMuted" style={styles.factLabel}>
        {label}
      </AppText>
      <AppText size={14} color="ink" style={styles.flex}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  body: { gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  photo: { borderRadius: 20, backgroundColor: colors.surfaceMuted },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.borderStrong },
  dotActive: { backgroundColor: colors.goldDeep, width: 18 },
  titleBlock: { gap: 4 },
  certified: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.35)',
  },
  facts: {
    gap: 10,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  fact: { flexDirection: 'row', gap: 12 },
  factLabel: { width: 100 },
});
