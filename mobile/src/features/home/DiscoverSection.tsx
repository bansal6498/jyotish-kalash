import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { useLanguage } from '@/components/useLanguage';
import { WEEKDAYS, type Planet } from '@/features/astrology/types';
import { SectionTitle, SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

type TileKey = 'gems' | 'rudraksha' | 'yantra' | 'poojaTile' | 'remedies' | 'mantraTile';

const TILES: { key: TileKey; bg: string; fg: string; icon: string; shop: boolean }[] = [
  {
    key: 'gems',
    bg: '#EEEAF8',
    fg: colors.violet,
    icon: 'M9 5h14l5 7-12 15L4 12zM4 12h24M12 5l4 22 4-22',
    shop: true,
  },
  {
    key: 'rudraksha',
    bg: '#F5E9DE',
    fg: '#8A4B2A',
    icon: 'M16 5a10 11 0 1 0 0.01 0zM16 5v22M10 7c-2 6-2 12 0 18M22 7c2 6 2 12 0 18',
    shop: true,
  },
  {
    key: 'yantra',
    bg: colors.goldWash,
    fg: colors.goldDeep,
    icon: 'M4 4h24v24H4zM16 7l8 14H8zM16 25 8 11h16z',
    shop: true,
  },
  {
    key: 'poojaTile',
    bg: '#FBE8E3',
    fg: '#B4533F',
    icon: 'M16 4c4 5 6 8 6 12a6 6 0 0 1-12 0c0-4 2-7 6-12zM9 28h14',
    shop: false,
  },
  {
    key: 'remedies',
    bg: '#ECEFE6',
    fg: '#4E6B3A',
    icon: 'M7 4h13l5 5v19H7zM11 13h10M11 18h10M11 23h6',
    shop: false,
  },
  {
    key: 'mantraTile',
    bg: '#E6EEF2',
    fg: '#2F5E73',
    icon: 'M16 4a12 12 0 1 0 .01 0zM11 13c2-3 8-3 9 1s-6 5-6 8 4 3 6 1',
    shop: false,
  },
];

// Each weekday is ruled by a graha; its beej mantra is recited that day.
const DAY_LORD: Record<(typeof WEEKDAYS)[number], Planet> = {
  sunday: 'sun',
  monday: 'moon',
  tuesday: 'mars',
  wednesday: 'mercury',
  thursday: 'jupiter',
  friday: 'venus',
  saturday: 'saturn',
};

function Tile({ tile }: { tile: (typeof TILES)[number] }) {
  const { t } = useTranslation();
  const content = (
    <>
      <View style={[styles.iconCircle, { backgroundColor: tile.bg }]}>
        <Svg
          width={26}
          height={26}
          viewBox="0 0 32 32"
          fill="none"
          stroke={tile.fg}
          strokeWidth={1.7}
          strokeLinejoin="round"
        >
          <Path d={tile.icon} />
        </Svg>
      </View>
      <AppText variant="label" weight="bold" color="ink" numberOfLines={1}>
        {t(`home.${tile.key}`)}
      </AppText>
      {!tile.shop && (
        <AppText variant="caption" color="goldDeep" style={styles.soon} numberOfLines={1}>
          {t('common.comingSoon')}
        </AppText>
      )}
    </>
  );
  if (!tile.shop) {
    return (
      <View style={[styles.tile, styles.tileMuted]} accessible>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate('/shop')}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

/** Shop categories, upcoming services, and the mantra for today's ruling graha. */
export function DiscoverSection() {
  const { t } = useTranslation();
  const language = useLanguage();
  const day = WEEKDAYS[new Date().getDay()] ?? 'sunday';
  const lord = DAY_LORD[day];
  return (
    <View style={styles.section}>
      <SectionTitle>{t('home.discoverTitle')}</SectionTitle>
      <View style={styles.grid}>
        {TILES.map((tile) => (
          <Tile key={tile.key} tile={tile} />
        ))}
      </View>
      <View style={styles.mantra} accessible>
        <View style={styles.flex}>
          <AppText variant="caption" color="goldDeep" style={styles.eyebrow}>
            {t('home.dayMantra', { day: t(`astro.weekday.${day}`) })}
          </AppText>
          <SerifText size={19} style={styles.mantraText}>
            {t(`home.mantra.${day}`)}
          </SerifText>
        </View>
        <View style={styles.lord} accessibilityLabel={t(`astro.planet.${lord}`)}>
          <SerifText size={language === 'hi' ? 18 : 16} color="gold">
            {t(`astro.planetShort.${lord}`)}
          </SerifText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 26, marginHorizontal: 20 },
  grid: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexBasis: '30%',
    flexGrow: 1,
    borderTopLeftRadius: 44,
    borderTopRightRadius: 44,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    paddingTop: 14,
    paddingBottom: 10,
    paddingHorizontal: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    gap: 6,
  },
  tileMuted: { backgroundColor: '#FBFAF6' },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soon: { fontSize: 11, marginTop: -6 },
  mantra: {
    marginTop: 12,
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: colors.goldWash,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flex: { flex: 1, minWidth: 0 },
  eyebrow: { fontSize: 12, letterSpacing: 1 },
  mantraText: { marginTop: 2 },
  lord: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.night,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
});
