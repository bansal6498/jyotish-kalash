import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { useKundli } from '@/features/astrology/api';
import type { KundliSection } from '@/features/astrology/KundliView';
import { currentChain } from '@/features/astrology/types';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { Gradient, SectionTitle, SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

function MiniChart() {
  return (
    <Svg
      width={86}
      height={86}
      viewBox="0 0 86 86"
      fill="none"
      stroke={colors.gold}
      strokeWidth={1.4}
    >
      <Rect x={3} y={3} width={80} height={80} rx={4} />
      <Path d="M3 3 83 83M83 3 3 83M43 3 83 43 43 83 3 43z" />
      <Circle cx={43} cy={22} r={2.6} fill={colors.gold} />
      <Circle cx={22} cy={43} r={2} fill={colors.ivory} stroke="none" />
      <Circle cx={64} cy={43} r={2} fill="#9C8BE0" stroke="none" />
    </Svg>
  );
}

const ICONS = {
  planets: (
    <Svg
      width={30}
      height={30}
      viewBox="0 0 32 32"
      fill="none"
      stroke={colors.violet}
      strokeWidth={1.6}
    >
      <Circle cx={16} cy={16} r={6} />
      <Ellipse cx={16} cy={16} rx={14} ry={5} transform="rotate(-20 16 16)" />
    </Svg>
  ),
  dasha: (
    <Svg
      width={30}
      height={30}
      viewBox="0 0 32 32"
      fill="none"
      stroke={colors.goldDeep}
      strokeWidth={1.6}
    >
      <Circle cx={16} cy={16} r={13} />
      <Path d="M16 3v13l9 6" />
    </Svg>
  ),
  manglik: (
    <Svg width={30} height={30} viewBox="0 0 32 32" fill="none" stroke="#B4533F" strokeWidth={1.6}>
      <Path d="M16 4 28 26H4z" />
      <Path d="M16 12v7M16 22.5v.5" />
    </Svg>
  ),
  matching: (
    <Svg width={30} height={30} viewBox="0 0 32 32" fill="none" stroke="#C2577A" strokeWidth={1.6}>
      <Circle cx={12} cy={16} r={8} />
      <Circle cx={20} cy={16} r={8} />
    </Svg>
  ),
};

function Tile({
  icon,
  title,
  body,
  golden,
  onPress,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  golden?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, golden && styles.tileGolden, pressed && styles.pressed]}
    >
      {golden && <Gradient colors={['#F3E6C8', '#EAD6AA']} angle={135} />}
      {icon}
      <AppText weight="bold" color="ink" style={styles.tileTitle} numberOfLines={2}>
        {title}
      </AppText>
      <AppText
        variant="caption"
        style={golden ? styles.goldenBody : styles.tileBody}
        numberOfLines={2}
      >
        {body}
      </AppText>
    </Pressable>
  );
}

/** My Kundli (primary birth profile) and shortcuts into its sections, plus Kundli matching. */
export function KundliWorldSection() {
  const { t } = useTranslation();
  const profiles = useBirthProfiles();
  const primary = profiles.data?.find((p) => p.isPrimary);
  const chart = useKundli(primary?.id).data?.chart;

  const open = (section?: KundliSection) =>
    primary
      ? router.navigate({
          pathname: '/kundli/[id]',
          params: section ? { id: primary.id, section } : { id: primary.id },
        })
      : router.navigate('/kundli');

  const dasha = chart
    ? currentChain(chart.dasha)
        .slice(0, 2)
        .map((p) => t(`astro.planet.${p.lord}`))
        .join(' – ')
    : '';

  return (
    <View style={styles.section}>
      <SectionTitle>{t('home.kundliWorld')}</SectionTitle>
      <View style={styles.grid}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('home.kundliTitle')}
          onPress={() => open()}
          style={({ pressed }) => [styles.hero, pressed && styles.pressed]}
        >
          <Gradient colors={[colors.nightRaised, '#1A1D44']} angle={120} />
          <MiniChart />
          <View style={styles.flex}>
            <SerifText size={19} color="ivory">
              {primary ? primary.name : t('home.kundliTitle')}
            </SerifText>
            {chart && (
              <AppText variant="caption" color="gold" style={styles.heroSigns}>
                {t('home.kundliSigns', {
                  lagna: t(`astro.sign.${chart.lagna.sign}`),
                  moon: t(`astro.sign.${chart.moonSign}`),
                })}
              </AppText>
            )}
            <AppText variant="caption" color="lavender" style={styles.heroBody}>
              {primary ? t('home.kundliBody') : t('horoscope.homeNoSign')}
            </AppText>
          </View>
        </Pressable>

        <View style={styles.row}>
          <Tile
            icon={ICONS.planets}
            title={t('home.planetsTitle')}
            body={t('home.planetsBody')}
            onPress={() => open('planets')}
          />
          <Tile
            icon={ICONS.dasha}
            title={t('home.dashaTitle')}
            body={dasha ? t('home.dashaNow', { chain: dasha }) : t('home.dashaBody')}
            onPress={() => open('dasha')}
          />
        </View>
        <View style={styles.row}>
          <Tile
            icon={ICONS.manglik}
            title={t('home.manglikTitle')}
            body={
              chart
                ? chart.manglik.isManglik
                  ? t('home.manglikYes')
                  : t('home.manglikNo')
                : t('home.manglikBody')
            }
            onPress={() => open('manglik')}
          />
          <Tile
            icon={ICONS.matching}
            title={t('home.matchingTitle')}
            body={t('home.matchingShort')}
            golden
            onPress={() => router.navigate('/matching')}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 28, marginHorizontal: 20 },
  grid: { marginTop: 12, gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  hero: {
    borderRadius: 24,
    padding: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    boxShadow: '0 12px 28px rgba(16,21,43,0.16)',
  },
  heroSigns: { marginTop: 2 },
  heroBody: { marginTop: 2 },
  tile: {
    flex: 1,
    borderRadius: 20,
    padding: 14,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  tileGolden: { borderColor: '#E2CFA0' },
  tileTitle: { marginTop: 8, fontSize: 15 },
  tileBody: { fontSize: 12, color: colors.inkMuted },
  goldenBody: { fontSize: 12, color: '#5A4A2A' },
  pressed: { opacity: 0.85 },
});
