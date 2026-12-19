import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { NAVY_HEADER_RADIUS, NavyHeader, NavyIconButton } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { SectionTitle } from '@/features/home/ui';
import { useShopCategories } from '@/features/shop/api';
import { CartHeaderButton } from '@/features/shop/ui';
import { useComingSoon } from '@/stores/comingSoon';
import { useSignedIn } from '@/stores/session';
import { colors, spacing } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Look = { icon: IconName; bg: string; fg: string };

// Icons and tints per category slug. Slugs are admin-editable, so a few also match on a keyword;
// anything else falls back to a plain tile.
const CATEGORY_LOOK: Record<string, Look> = {
  gemstones: { icon: 'diamond-outline', bg: '#EEEAF8', fg: colors.violet },
  'rudraksha-malas': { icon: 'radio-button-on-outline', bg: '#F5E9DE', fg: '#8A4B2A' },
  yantras: { icon: 'shapes-outline', bg: colors.goldWash, fg: colors.goldDeep },
  'puja-essentials': { icon: 'flower-outline', bg: '#FBE8EC', fg: '#B0405A' },
};
const KEYWORD_LOOK: { match: string; look: Look }[] = [
  { match: 'vastu', look: { icon: 'home-outline', bg: '#E3F1EC', fg: '#2F7A64' } },
  { match: 'puja', look: CATEGORY_LOOK['puja-essentials'] as Look },
  { match: 'other', look: { icon: 'cube-outline', bg: '#E9ECF8', fg: '#3F4A9E' } },
];
const FALLBACK_LOOK: Look = { icon: 'sparkles-outline', bg: colors.goldWash, fg: colors.goldDeep };

const lookFor = (slug: string): Look =>
  CATEGORY_LOOK[slug] ?? KEYWORD_LOOK.find((k) => slug.includes(k.match))?.look ?? FALLBACK_LOOK;

const SOON: { key: 'remedies' | 'courses'; icon: IconName; bg: string; fg: string }[] = [
  { key: 'remedies', icon: 'document-text-outline', bg: '#ECEFE6', fg: '#4E6B3A' },
  { key: 'courses', icon: 'book-outline', bg: '#E9ECF8', fg: '#3F4A9E' },
];

/** The Shop tab's first screen: book a pooja, browse by category, and see what is coming next. */
export default function ShopStorefrontScreen() {
  const { t, i18n } = useTranslation();
  const signedIn = useSignedIn();
  const categories = useShopCategories();
  const openCategory = (slug: string) =>
    router.navigate({ pathname: '/shop/products', params: { category: slug } });

  return (
    <Screen
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      refreshing={categories.isRefetching}
      onRefresh={() => void categories.refetch()}
      header={
        <NavyHeader
          title={t('shop.title')}
          subtitle={t('shop.store.subtitle')}
          back={false}
          right={
            signedIn ? (
              <View style={styles.headerButtons}>
                <NavyIconButton
                  icon="receipt-outline"
                  label={t('shop.orders.title')}
                  onPress={() => router.push('/shop/orders')}
                />
                <CartHeaderButton />
              </View>
            ) : undefined
          }
        />
      }
    >
      <View style={styles.body}>
        <Card
          tone="primary"
          accessibilityLabel={t('shop.store.poojaTitle')}
          onPress={() => router.navigate('/pooja')}
          style={styles.hero}
        >
          <View style={styles.heroIcon}>
            <Ionicons name="flame-outline" size={30} color={colors.goldDeep} />
          </View>
          <View style={styles.flex}>
            <AppText variant="title" color="ink">
              {t('shop.store.poojaTitle')}
            </AppText>
            <AppText size={13} color="textMuted">
              {t('shop.store.poojaBody')}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.textMuted} />
        </Card>

        <SectionTitle>{t('shop.store.byCategory')}</SectionTitle>
        <View style={styles.grid}>
          {(categories.data ?? []).map((c) => {
            const look = lookFor(c.slug);
            const label = i18n.language === 'hi' ? c.nameHi : c.nameEn;
            return (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => openCategory(c.slug)}
                style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
              >
                <View style={[styles.tileIcon, { backgroundColor: look.bg }]}>
                  <Ionicons name={look.icon} size={22} color={look.fg} />
                </View>
                <AppText weight="bold" color="ink" numberOfLines={2} style={styles.tileLabel}>
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <Button
          title={t('shop.store.seeAll')}
          variant="secondary"
          onPress={() => router.navigate('/shop/products')}
        />

        <SectionTitle>{t('shop.store.comingSoon')}</SectionTitle>
        <View style={styles.soonRow}>
          {SOON.map((s) => {
            const title = t(`shop.services.${s.key}.title`);
            return (
              <Pressable
                key={s.key}
                accessibilityRole="button"
                accessibilityLabel={`${title}, ${t('common.comingSoon')}`}
                onPress={() => useComingSoon.getState().show(s.key, title)}
                style={({ pressed }) => [styles.soonCard, pressed && styles.pressed]}
              >
                <View style={[styles.soonIcon, { backgroundColor: s.bg }]}>
                  <Ionicons name={s.icon} size={18} color={s.fg} />
                </View>
                <AppText weight="bold" color="ink" size={13} numberOfLines={2} style={styles.flex}>
                  {title}
                </AppText>
                <View style={styles.soonTag}>
                  <AppText weight="bold" color="goldDeep" style={styles.soonText}>
                    {t('home.soon')}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  flex: { flex: 1, gap: 2 },
  headerButtons: { flexDirection: 'row', gap: 8 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 20 },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: 96,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { fontSize: 12.5, textAlign: 'center' },
  pressed: { opacity: 0.75 },
  soonRow: { flexDirection: 'row', gap: 10 },
  soonCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  soonIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soonTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: colors.goldWash,
  },
  soonText: { fontSize: 11, lineHeight: 16 },
});
