import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { SectionHeader } from '@/features/home/ui';
import { useComingSoon } from '@/stores/comingSoon';
import { colors } from '@/theme';

type TileKey = 'gems' | 'rudraksha' | 'yantra' | 'poojaBook' | 'remedies' | 'courses';

// `ready: false` = the service is not open yet; the tile shows a "Soon" tag and opens the notify sheet.
// `category`: the shop category slug the tile opens (as seeded; an unknown one shows all).
// `href`: a screen the tile opens instead of the shop (pooja booking).
const TILES: {
  key: TileKey;
  bg: string;
  fg: string;
  icon: string;
  ready: boolean;
  category?: string;
  /** Opens this screen instead of the shop. */
  href?: '/pooja';
}[] = [
  {
    key: 'gems',
    bg: '#EEEAF8',
    fg: colors.violet,
    icon: 'M9 5h14l5 7-12 15L4 12zM4 12h24M12 5l4 22 4-22',
    ready: true,
    category: 'gemstones',
  },
  {
    key: 'rudraksha',
    bg: '#F5E9DE',
    fg: '#8A4B2A',
    icon: 'M16 5a10 11 0 1 0 0.01 0zM16 5v22M10 7c-2 6-2 12 0 18M22 7c2 6 2 12 0 18',
    ready: true,
    category: 'rudraksha-malas',
  },
  {
    key: 'yantra',
    bg: colors.goldWash,
    fg: colors.goldDeep,
    icon: 'M4 4h24v24H4zM16 7l8 14H8zM16 25 8 11h16z',
    ready: true,
    category: 'yantras',
  },
  {
    key: 'poojaBook',
    bg: '#FBE8E3',
    fg: '#B4533F',
    icon: 'M16 4c4 5 6 8 6 12a6 6 0 0 1-12 0c0-4 2-7 6-12zM9 28h14',
    ready: true,
    href: '/pooja',
  },
  {
    key: 'remedies',
    bg: '#ECEFE6',
    fg: '#4E6B3A',
    icon: 'M7 4h13l5 5v19H7zM11 13h10M11 18h10M11 23h6',
    ready: false,
  },
  {
    key: 'courses',
    bg: '#E9ECF8',
    fg: '#3F4A9E',
    icon: 'M5 6h8a4 4 0 0 1 3 2 4 4 0 0 1 3-2h8v18h-8a4 4 0 0 0-3 2 4 4 0 0 0-3-2H5zM16 8v18',
    ready: false,
  },
];

function Tile({ tile }: { tile: (typeof TILES)[number] }) {
  const { t } = useTranslation();
  const label = t(`home.${tile.key}`);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tile.ready ? label : `${label}, ${t('common.comingSoon')}`}
      onPress={() => {
        if (!tile.ready) useComingSoon.getState().show(tile.key, label);
        else if (tile.href) router.navigate(tile.href);
        else
          router.navigate({
            pathname: '/shop/products',
            params: { category: tile.category ?? '' },
          });
      }}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: tile.bg }]}>
        <Svg
          width={22}
          height={22}
          viewBox="0 0 32 32"
          fill="none"
          stroke={tile.fg}
          strokeWidth={1.8}
          strokeLinejoin="round"
        >
          <Path d={tile.icon} />
        </Svg>
      </View>
      <AppText weight="bold" color="ink" numberOfLines={1} style={styles.label}>
        {label}
      </AppText>
      {!tile.ready && (
        <View style={styles.soon}>
          <AppText weight="bold" color="goldDeep" style={styles.soonText}>
            {t('home.soon')}
          </AppText>
        </View>
      )}
    </Pressable>
  );
}

/** Products and paid services: gemstones, Rudraksha, yantras, pooja booking, remedies, courses. */
export function ShopSection() {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <SectionHeader title={t('home.shopBrowseTitle')} link="/shop" />
      <View style={styles.grid}>
        {TILES.map((tile) => (
          <Tile key={tile.key} tile={tile} />
        ))}
        {/* Keeps a short last row the same width as the others instead of stretching it. */}
        {Array.from({ length: (3 - (TILES.length % 3)) % 3 }, (_, i) => (
          <View key={`filler-${i}`} style={styles.filler} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 22, marginHorizontal: 20 },
  grid: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    minHeight: 84,
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  filler: { flexBasis: '30%', flexGrow: 1 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 12.5 },
  soon: {
    position: 'absolute',
    top: 6,
    right: 6,
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: colors.goldWash,
  },
  soonText: { fontSize: 9.5, lineHeight: 15 },
  pressed: { opacity: 0.75 },
});
