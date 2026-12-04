import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { usePanchang } from '@/features/astrology/api';
import { tithiKey } from '@/features/astrology/labels';
import {
  choghadiyaQuality,
  currentChoghadiya,
  wallTime,
  type ChoghadiyaPeriod,
  type Panchang,
} from '@/features/astrology/types';
import { useEffectivePanchangPlace } from '@/features/astrology/usePanchangPlace';
import { Gradient, SerifText } from '@/features/home/ui';
import { toIsoDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme';

// Sun path: half an ellipse from sunrise (left) to sunset (right), in a 310×92 box.
const CX = 155;
const BASE = 84;
const RX = 141;
const RY = 70;

function sunPoint(progress: number) {
  const angle = Math.PI * (1 - progress);
  return { x: CX + RX * Math.cos(angle), y: BASE - RY * Math.sin(angle) };
}

/** Current time, updated every minute so the sun moves along its path. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function SunArc({ panchang, now }: { panchang: Panchang; now: number }) {
  const { t } = useTranslation();
  const rise = Date.parse(panchang.sunrise);
  const set = Date.parse(panchang.sunset);
  const raw = (now - rise) / (set - rise);
  const daytime = raw >= 0 && raw <= 1;
  const progress = Math.min(Math.max(raw, 0), 1);
  const sun = sunPoint(progress);
  return (
    <View accessible accessibilityLabel={t('home.sunPosition')} style={styles.arcWrap}>
      <Svg width="100%" height="100%" viewBox="0 0 310 92">
        <Path
          d={`M${CX - RX} ${BASE} A${RX} ${RY} 0 0 1 ${CX + RX} ${BASE}`}
          fill="none"
          stroke={colors.ivory}
          strokeOpacity={0.18}
          strokeWidth={1.5}
          strokeDasharray="3 5"
        />
        {progress > 0 && (
          <Path
            d={`M${CX - RX} ${BASE} A${RX} ${RY} 0 0 1 ${sun.x} ${sun.y}`}
            fill="none"
            stroke={colors.gold}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        )}
        <Circle cx={sun.x} cy={sun.y} r={15} fill={colors.gold} fillOpacity={daytime ? 0.18 : 0} />
        <Circle
          cx={sun.x}
          cy={sun.y}
          r={daytime ? 9 : 6}
          fill={colors.gold}
          opacity={daytime ? 1 : 0.5}
        />
        <Line x1={0} y1={BASE} x2={310} y2={BASE} stroke={colors.ivory} strokeOpacity={0.15} />
      </Svg>
    </View>
  );
}

function TimeTile({ label, value, tone }: { label: string; value: string; tone: 'warn' | 'good' }) {
  return (
    <View style={[styles.tile, tone === 'warn' ? styles.tileWarn : styles.tileGood]}>
      <AppText
        variant="caption"
        style={[styles.tileLabel, tone === 'warn' ? styles.warnText : styles.goodText]}
      >
        {label}
      </AppText>
      <AppText weight="bold" color="ivory" style={styles.tileValue}>
        {value}
      </AppText>
    </View>
  );
}

const QUALITY_TONE = {
  good: { tile: 'tileGood', text: 'goodText' },
  neutral: { tile: 'tileNeutral', text: 'neutralText' },
  bad: { tile: 'tileWarn', text: 'warnText' },
} as const;

/** The Choghadiya running now: its name, whether it is auspicious, when it ends and what comes next. */
function ChoghadiyaTile({ now, next }: { now: ChoghadiyaPeriod; next: ChoghadiyaPeriod | null }) {
  const { t } = useTranslation();
  const quality = choghadiyaQuality(now.name);
  const tone = QUALITY_TONE[quality];
  const name = t(`panchang.choghadiyaName.${now.name}`);
  const qualityLabel = t(`panchang.choghadiyaQuality.${quality}`);
  return (
    <View
      accessible
      accessibilityLabel={t('panchang.choghadiyaNowA11y', {
        name,
        quality: qualityLabel,
        time: wallTime(now.end),
      })}
      style={[styles.tile, styles.choghadiya, styles[tone.tile]]}
    >
      <View style={styles.choghadiyaTop}>
        <AppText variant="caption" style={[styles.tileLabel, styles[tone.text]]}>
          {t('panchang.choghadiyaNow')}
        </AppText>
        <View style={[styles.qualityChip, styles[tone.tile]]}>
          <AppText variant="caption" weight="bold" style={[styles.qualityText, styles[tone.text]]}>
            {qualityLabel}
          </AppText>
        </View>
      </View>
      <View style={styles.choghadiyaMain}>
        <AppText weight="bold" color="ivory" style={styles.choghadiyaName}>
          {name}
        </AppText>
        <AppText weight="bold" color="ivory" style={styles.tileValue}>
          {t('panchang.range', { from: wallTime(now.start), to: wallTime(now.end) })}
        </AppText>
      </View>
      {next && (
        <AppText variant="caption" color="lavenderMuted" style={styles.choghadiyaNext}>
          {t('panchang.choghadiyaNext', {
            name: t(`panchang.choghadiyaName.${next.name}`),
            time: wallTime(next.start),
          })}
        </AppText>
      )}
    </View>
  );
}

/** Today's Panchang on the navy hero: tithi, sun path, Rahu Kaal, Abhijit and the running Choghadiya. */
export function PanchangHeroCard() {
  const { t } = useTranslation();
  const { place } = useEffectivePanchangPlace();
  const now = useNow();
  const today = new Date(now);
  const query = usePanchang(toIsoDate(today), place);
  const p = query.data;
  // Before sunrise the Vedic day (and its night Choghadiya) is still yesterday's.
  const beforeSunrise = p !== undefined && now < Date.parse(p.sunrise);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const previous = usePanchang(toIsoDate(yesterday), beforeSunrise ? place : null).data;
  const choghadiya = p
    ? currentChoghadiya(p.choghadiya, now, beforeSunrise ? (previous?.choghadiya ?? []) : [])
    : null;
  const openPanchang = () => router.push('/panchang');
  const range = (w: { start: string; end: string }) =>
    t('panchang.range', { from: wallTime(w.start), to: wallTime(w.end) });

  return (
    <View style={styles.card}>
      <Gradient colors={['#2B2A6B', '#1B1D45', '#151937']} angle={155} />
      <View style={styles.topRow}>
        <AppText variant="caption" weight="bold" color="gold" style={styles.eyebrow}>
          {t('home.panchangTitle')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            place ? t('home.panchangPlace', { place: place.placeName }) : t('panchang.choosePlace')
          }
          onPress={openPanchang}
          style={({ pressed }) => [styles.placeChip, pressed && styles.pressed]}
        >
          <Ionicons name="location-outline" size={14} color={colors.gold} />
          <AppText variant="caption" color="ivory" numberOfLines={1} style={styles.placeText}>
            {place ? place.placeName.split(',')[0] : t('panchang.choosePlace')}
          </AppText>
          <Ionicons name="chevron-down" size={12} color={colors.ivory} />
        </Pressable>
      </View>

      {place === null ? (
        <AppText color="lavender" style={styles.message}>
          {t('panchang.homeSetPlace')}
        </AppText>
      ) : p ? (
        <>
          <SerifText size={26} color="ivory" style={styles.tithi}>
            {t(`astro.tithi.${tithiKey(p.tithi.number)}`)}
          </SerifText>
          <AppText variant="caption" color="lavender" style={styles.subline}>
            {t('home.panchangSubline', {
              month: t(`astro.month.${p.lunarMonth}`),
              paksha: t(`astro.paksha.${p.paksha}`),
              nakshatra: t(`astro.nakshatra.${p.nakshatra.nakshatra}`),
            })}
          </AppText>
          <SunArc panchang={p} now={now} />
          <View style={styles.sunTimes}>
            <AppText variant="caption" color="lavenderMuted">
              {`${t('panchang.sunrise')} `}
              <AppText variant="caption" weight="bold" color="ivory">
                {wallTime(p.sunrise)}
              </AppText>
            </AppText>
            <AppText variant="caption" color="lavenderMuted">
              {`${t('panchang.sunset')} `}
              <AppText variant="caption" weight="bold" color="ivory">
                {wallTime(p.sunset)}
              </AppText>
            </AppText>
          </View>
          <View style={styles.tiles}>
            <TimeTile label={t('panchang.rahuKaal')} value={range(p.rahuKaal)} tone="warn" />
            <TimeTile
              label={t('panchang.abhijit')}
              value={p.abhijit ? range(p.abhijit) : '—'}
              tone="good"
            />
          </View>
          {choghadiya && <ChoghadiyaTile now={choghadiya.current} next={choghadiya.next} />}
        </>
      ) : query.isError ? (
        <AppText color="lavender" style={styles.message}>
          {errorMessage(query.error, t)}
        </AppText>
      ) : (
        <ActivityIndicator color={colors.gold} style={styles.loading} />
      )}

      <Pressable
        accessibilityRole="link"
        onPress={openPanchang}
        hitSlop={8}
        style={({ pressed }) => [styles.more, pressed && styles.pressed]}
      >
        <AppText weight="bold" color="gold" style={styles.moreText}>
          {place === null ? t('panchang.choosePlace') : t('home.viewFullPanchang')}
        </AppText>
        <Ionicons name="arrow-forward" size={15} color={colors.gold} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 22,
    marginHorizontal: 20,
    borderRadius: 28,
    padding: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.28)',
    boxShadow: '0 18px 40px rgba(0,0,0,0.35)',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  eyebrow: { fontSize: 12, letterSpacing: 1.6 },
  placeChip: {
    minHeight: 36,
    maxWidth: '60%',
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(248,246,240,0.25)',
    backgroundColor: 'rgba(16,21,43,0.5)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  placeText: { flexShrink: 1 },
  tithi: { marginTop: 10 },
  subline: { fontSize: 13.5 },
  message: { marginTop: spacing.md },
  loading: { marginVertical: spacing.xl },
  arcWrap: {
    width: '100%',
    maxWidth: 340,
    aspectRatio: 310 / 92,
    alignSelf: 'center',
    marginTop: 14,
  },
  sunTimes: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -2 },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 14 },
  tile: { flex: 1, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1 },
  tileWarn: { backgroundColor: 'rgba(214,96,80,0.12)', borderColor: 'rgba(232,140,120,0.3)' },
  tileGood: { backgroundColor: 'rgba(214,174,104,0.1)', borderColor: 'rgba(214,174,104,0.28)' },
  tileNeutral: { backgroundColor: 'rgba(201,198,227,0.08)', borderColor: 'rgba(201,198,227,0.26)' },
  tileLabel: { fontSize: 12 },
  warnText: { color: '#F2B6A8' },
  goodText: { color: '#E3C690' },
  neutralText: { color: colors.lavender },
  choghadiya: { flex: 0, marginTop: 10 },
  choghadiyaTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  qualityChip: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 1 },
  qualityText: { fontSize: 11 },
  choghadiyaMain: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 2,
    gap: spacing.sm,
  },
  choghadiyaName: { fontSize: 18 },
  choghadiyaNext: { marginTop: 2, fontSize: 12 },
  tileValue: { fontSize: 15 },
  more: {
    marginTop: 14,
    minHeight: 32,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  moreText: { fontSize: 14 },
  pressed: { opacity: 0.7 },
});
