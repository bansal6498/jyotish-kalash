import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { formatRupees } from '@/features/consultations/format';
import { ModeIcon } from '@/features/consultations/ui';
import { PoojaImage } from '@/features/pooja/ui';
import { ProductImage } from '@/features/shop/ui';
import { useWishlist, type WishlistItem } from '@/features/wishlist/api';
import { WishlistHeart } from '@/features/wishlist/ui';
import { colors } from '@/theme';

function open(item: WishlistItem) {
  switch (item.kind) {
    case 'pooja':
      router.navigate({ pathname: '/pooja/[id]', params: { id: item.itemId } });
      return;
    case 'consultation':
      router.navigate({ pathname: '/consult/book/[typeId]', params: { typeId: item.itemId } });
      return;
    case 'product':
      router.navigate({ pathname: '/shop/product/[id]', params: { id: item.itemId } });
      return;
  }
}

export default function WishlistScreen() {
  const { t } = useTranslation();
  const query = useWishlist();
  return (
    <Screen
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      scroll={false}
      header={<NavyHeader title={t('wishlist.title')} />}
    >
      <ResourceList
        query={query}
        gap={12}
        empty={
          <EmptyState
            icon="heart-outline"
            title={t('wishlist.empty')}
            body={t('wishlist.emptyHint')}
          />
        }
        renderItem={(item) => <WishlistRow item={item} />}
      />
    </Screen>
  );
}

function WishlistRow({ item }: { item: WishlistItem }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const name = lang === 'hi' ? item.nameHi : item.nameEn;
  const price = formatRupees(item.pricePaise, lang);
  const detail =
    item.kind === 'consultation' && item.durationMinutes !== null && item.mode !== null
      ? `${t('consult.minutes', { count: item.durationMinutes })} · ${t(`consult.mode.${item.mode}`)}`
      : t(`wishlist.kind.${item.kind}`);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${price}`}
      onPress={() => open(item)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {item.kind === 'product' && <ProductImage uri={item.imageUrl} size={64} />}
      {item.kind === 'pooja' && <PoojaImage uri={item.imageUrl} size={64} />}
      {item.kind === 'consultation' && (
        <View style={styles.modeIcon}>
          <ModeIcon mode={item.mode ?? 'audio'} color={colors.gold} />
        </View>
      )}
      <View style={styles.flex}>
        <AppText weight="bold" color="ink" numberOfLines={2}>
          {name}
        </AppText>
        <AppText size={13} color="inkMuted" numberOfLines={1}>
          {detail}
        </AppText>
        <AppText size={14} weight="bold" color="goldDeep">
          {price}
        </AppText>
        {item.kind === 'product' && !item.inStock && (
          <AppText size={12} weight="bold" color="error">
            {t('shop.outOfStock')}
          </AppText>
        )}
      </View>
      <WishlistHeart kind={item.kind} itemId={item.itemId} />
      <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  pressed: { opacity: 0.6 },
  modeIcon: {
    width: 64,
    height: 64,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.navy,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
});
