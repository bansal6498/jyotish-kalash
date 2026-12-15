import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { SectionHeader } from '@/features/home/ui';
import { colors } from '@/theme';

type TileKey = 'gems' | 'rudraksha' | 'yantra' | 'pujaItems' | 'poojaBook' | 'remedies';

// `ready: false` = the service is not open yet; the tile shows a "Soon" tag and does nothing.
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
    key: 'pujaItems',
    bg: '#E6EEF2',
    fg: '#2F5E73',
    icon: 'M4 17h24c0 5-5 9-12 9S4 22 4 17zM16 6c2 2.5 3 4 3 5.5a3 3 0 0 1-6 0C13 10 14 8.5 16 6zM12 26l-2 3h12l-2-3',
    ready: true,
    category: 'puja-essentials',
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
];

function Tile({ tile }: { tile: (typeof TILES)[number] }) {
  const { t } = useTranslation();
  const label = t(`home.${tile.key}`);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tile.ready ? label : `${label}, ${t('common.comingSoon')}`}
      accessibilityState={{ disabled: !tile.ready }}
      disabled={!tile.ready}
      onPress={() =>
        tile.href
          ? router.navigate(tile.href)
          : router.navigate({ pathname: '/shop', params: { category: tile.category ?? '' } })
      }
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

/** Products and paid services: gemstones, Rudraksha, yantras, puja items, pooja booking, remedies. */
export function ShopSection() {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <SectionHeader title={t('home.shopTitle')} link="/shop" />
      <View style={styles.grid}>
        {TILES.map((tile) => (
          <Tile key={tile.key} tile={tile} />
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
