import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { AppText } from '@/components/AppText';
import { NAVY_HEADER_RADIUS, NavyHeader, NavyIconButton } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { SectionTitle } from '@/features/home/ui';
import { useCart, useProducts, useShopCategories, type ProductListItem } from '@/features/shop/api';
import { ProductCard } from '@/features/shop/ui';
import { errorMessage } from '@/lib/errors';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useSignedIn } from '@/stores/session';
import { colors } from '@/theme';

const GAP = 12;
const ALL = '';

export default function ShopScreen() {
  const { t, i18n } = useTranslation();
  const signedIn = useSignedIn();
  const cart = useCart();
  const categories = useShopCategories();
  // The category lives in the URL, so Home's tiles can open one.
  const params = useLocalSearchParams<{ category?: string }>();
  const wanted = params.category ?? ALL;
  const category =
    wanted !== ALL && categories.data?.some((c) => c.slug === wanted) === true ? wanted : ALL;
  const setCategory = (slug: string) => router.setParams({ category: slug });
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 350);
  const browsing = category === ALL && q === '';
  const featured = useProducts({ featured: true });
  const products = useProducts({ category: category || undefined, q: q || undefined });
  const [width, setWidth] = useState(0);
  const tile = width > 0 ? Math.floor((width - GAP) / 2) : 0;
  const cartCount = cart.data?.items.reduce((sum, line) => sum + line.quantity, 0) ?? 0;

  const open = (p: ProductListItem) =>
    router.push({ pathname: '/shop/product/[id]', params: { id: p.id } });

  const header = (
    <NavyHeader
      title={t('shop.title')}
      subtitle={t('shop.subtitle')}
      back={false}
      right={
        signedIn ? (
          <View style={styles.headerButtons}>
            <NavyIconButton
              icon="receipt-outline"
              label={t('shop.orders.title')}
              onPress={() => router.push('/shop/orders')}
            />
            <View>
              <NavyIconButton
                icon="bag-handle-outline"
                label={
                  cartCount > 0
                    ? t('shop.cart.titleCount', { count: cartCount })
                    : t('shop.cart.title')
                }
                onPress={() => router.push('/shop/cart')}
              />
              {cartCount > 0 && (
                <View style={styles.badge} pointerEvents="none">
                  <AppText size={11} weight="bold" color="night">
                    {String(cartCount)}
                  </AppText>
                </View>
              )}
            </View>
          </View>
        ) : undefined
      }
    />
  );

  const grid = (items: ProductListItem[]) => (
    <View style={styles.grid}>
      {tile > 0 &&
        items.map((p) => (
          <ProductCard key={p.id} product={p} width={tile} onPress={() => open(p)} />
        ))}
    </View>
  );

  const featuredItems = featured.data ?? [];

  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      refreshing={products.isRefetching}
      onRefresh={() => {
        void products.refetch();
        void featured.refetch();
        void categories.refetch();
      }}
    >
      <View
        style={styles.body}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      >
        <TextField
          label={t('shop.searchLabel')}
          placeholder={t('shop.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          maxLength={100}
          returnKeyType="search"
          autoCorrect={false}
        />

        <ScrollView
          horizontal
          style={styles.chipScroller}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          accessibilityRole="tablist"
        >
          {[
            { id: ALL, slug: ALL, label: t('shop.allCategories') },
            ...(categories.data ?? []).map((c) => ({
              id: c.id,
              slug: c.slug,
              label: i18n.language === 'hi' ? c.nameHi : c.nameEn,
            })),
          ].map((c) => {
            const selected = category === c.slug;
            return (
              <Pressable
                key={c.id || 'all'}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setCategory(c.slug)}
                style={({ pressed }) => [
                  styles.chip,
                  selected && styles.chipSelected,
                  pressed && styles.pressed,
                ]}
              >
                <AppText size={14} weight="medium" color={selected ? 'textOnPrimary' : 'ink'}>
                  {c.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {browsing && featuredItems.length > 0 && (
          <>
            <SectionTitle>{t('shop.featured')}</SectionTitle>
            {grid(featuredItems.slice(0, 4))}
            <SectionTitle>{t('shop.allProducts')}</SectionTitle>
          </>
        )}

        {products.data === undefined ? (
          products.isError ? (
            <ErrorState
              message={errorMessage(products.error, t)}
              onRetry={() => void products.refetch()}
            />
          ) : (
            <LoadingState />
          )
        ) : products.data.length === 0 ? (
          <EmptyState
            icon="bag-handle-outline"
            title={browsing ? t('shop.emptyAll') : t('shop.emptyFilter')}
          />
        ) : (
          grid(products.data)
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  headerButtons: { flexDirection: 'row', gap: 8 },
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
  chipScroller: { flexGrow: 0 },
  chips: { gap: 8, paddingRight: 8, alignItems: 'center' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  pressed: { opacity: 0.7 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
});
