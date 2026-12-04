import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { OfflineBanner } from '@/components/OfflineBanner';
import { usePanchang } from '@/features/astrology/api';
import { tithiKey } from '@/features/astrology/labels';
import {
  WEEKDAYS,
  choghadiyaQuality,
  currentChoghadiya,
  wallTime,
  type ChoghadiyaPeriod,
  type Panchang,
} from '@/features/astrology/types';
import { useEffectivePanchangPlace } from '@/features/astrology/usePanchangPlace';
import { moonLitPath } from '@/features/home/moonPhase';
import { SerifText } from '@/features/home/ui';
import { useMe } from '@/features/me/api';
import { toIsoDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

const RAHU = '#E88C78';
const RAHU_TEXT = '#F2B6A8';
const MOON_LIT = '#F3E6C8';

/** Current time, updated every minute (Choghadiya changes during the day). */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const QUALITY_TONE = {
  good: { card: 'toneGood', text: 'goodText' },
  neutral: { card: 'toneNeutral', text: 'neutralText' },
  bad: { card: 'toneBad', text: 'badText' },
} as const;

/** The Choghadiya running now: its name, whether it is auspicious, when it ends and what comes next. */
function ChoghadiyaCard({ now, next }: { now: ChoghadiyaPeriod; next: ChoghadiyaPeriod | null }) {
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
      style={[styles.choghadiya, styles[tone.card]]}
    >
      <View style={styles.flex}>
        <AppText variant="caption" style={[styles.timeLabel, styles[tone.text]]}>
          {t('panchang.choghadiyaNow')}
        </AppText>
        <AppText weight="bold" color="ivory" style={styles.choghadiyaName}>
          {`${name} · `}
          <AppText weight="bold" color="ivory" style={styles.timeValue}>
            {t('panchang.range', { from: wallTime(now.start), to: wallTime(now.end) })}
          </AppText>
        </AppText>
        {next && (
          <AppText variant="caption" color="lavenderMuted" style={styles.timeLabel}>
            {t('panchang.choghadiyaNext', {
              name: t(`panchang.choghadiyaName.${next.name}`),
              time: wallTime(next.start),
            })}
          </AppText>
        )}
      </View>
      <View style={[styles.qualityChip, styles[tone.card]]}>
        <AppText variant="caption" weight="bold" style={[styles.qualityText, styles[tone.text]]}>
          {qualityLabel}
        </AppText>
      </View>
    </View>
  );
}

/** Gold orbit rings and a few stars behind the hero. */
function Backdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={390} height={360} viewBox="0 0 390 360" style={styles.backdrop}>
        <G fill="none" stroke={colors.gold} strokeOpacity={0.16}>
          <Circle cx={320} cy={150} r={70} />
          <Circle cx={320} cy={150} r={100} />
          <Circle cx={320} cy={150} r={130} strokeDasharray="2 6" />
        </G>
        <G fill={colors.ivory} fillOpacity={0.7}>
          <Circle cx={30} cy={60} r={1} />
          <Circle cx={150} cy={40} r={1.2} />
          <Circle cx={200} cy={120} r={0.9} />
          <Circle cx={60} cy={200} r={1} />
          <Circle cx={250} cy={70} r={1} />
        </G>
      </Svg>
    </View>
  );
}

function Header() {
  const { t } = useTranslation();
  const me = useMe();
  const name = me.data?.name?.trim();
  return (
    <View style={styles.header}>
      <View style={styles.flex}>
        {name ? (
          <>
            <AppText variant="caption" color="gold" style={styles.hello}>
              {t('home.greetingNoName')}
            </AppText>
            <SerifText size={26} color="ivory" numberOfLines={1} accessibilityRole="header">
              {name}
            </SerifText>
          </>
        ) : (
          <SerifText size={26} color="ivory" accessibilityRole="header">
            {t('home.greetingNoName')}
          </SerifText>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('home.openProfile')}
        onPress={() => router.navigate('/profile')}
        hitSlop={4}
        style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
      >
        {name ? (
          <SerifText size={19} color="gold" style={styles.initial}>
            {name.charAt(0).toUpperCase()}
          </SerifText>
        ) : (
          <Ionicons name="person-outline" size={20} color={colors.gold} />
        )}
      </Pressable>
    </View>
  );
}

/** Moon disc lit as for today's tithi. */
function MoonPhase({ panchang }: { panchang: Panchang }) {
  const { t } = useTranslation();
  const tithi = t(`astro.tithi.${tithiKey(panchang.tithi.number)}`);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('home.moonLabel', {
        tithi,
        paksha: t(`astro.paksha.${panchang.tithi.paksha}`),
      })}
    >
      <Svg width={54} height={54} viewBox="0 0 54 54">
        <Circle
          cx={27}
          cy={27}
          r={22}
          fill={colors.nightRaised}
          stroke={colors.gold}
          strokeOpacity={0.5}
        />
        <Path d={moonLitPath(panchang.tithi.number, 27, 27, 22)} fill={MOON_LIT} />
      </Svg>
    </View>
  );
}

function DateBlock({ panchang, now }: { panchang: Panchang | undefined; now: Date }) {
  const { t, i18n } = useTranslation();
  const month = now.toLocaleDateString(i18n.language === 'hi' ? 'hi-IN' : 'en-IN', {
    month: 'long',
  });
  const weekday = t(`astro.weekday.${WEEKDAYS[now.getDay()] ?? 'sunday'}`);
  return (
    <View style={styles.dateRow}>
      <SerifText size={64} color="gold" style={styles.dayNumber}>
        {String(now.getDate()).padStart(2, '0')}
      </SerifText>
      <View style={styles.flex}>
        <AppText weight="bold" color="ivory" style={styles.monthLine}>
          {`${month}, ${weekday}`}
        </AppText>
        {panchang && (
          <AppText variant="caption" color="lavender">
            {t('home.lunarDate', {
              month: t(`astro.month.${panchang.lunarMonth}`),
              paksha: t(`home.pakshaShort.${panchang.tithi.paksha}`),
              tithi: t(`astro.tithi.${tithiKey(panchang.tithi.number)}`),
            })}
          </AppText>
        )}
      </View>
      {panchang && <MoonPhase panchang={panchang} />}
    </View>
  );
}

/** Vrat observed on today's tithi, if any. */
function vratKey(tithi: number) {
  if (tithi === 11 || tithi === 26) return 'home.vrat.ekadashi' as const;
  if (tithi === 15) return 'home.vrat.purnima' as const;
  if (tithi === 30) return 'home.vrat.amavasya' as const;
  return null;
}

function Chips({ panchang }: { panchang: Panchang }) {
  const { t } = useTranslation();
  const vrat = vratKey(panchang.tithi.number);
  return (
    <View style={styles.chips}>
      <View style={styles.chip}>
        <AppText variant="caption" color="ivory">
          {`${t('panchang.nakshatra')} `}
          <AppText variant="caption" weight="bold" color="ivory">
            {t(`astro.nakshatra.${panchang.nakshatra.nakshatra}`)}
          </AppText>
        </AppText>
      </View>
      <View style={styles.chip}>
        <AppText variant="caption" color="ivory">
          {`${t('panchang.yoga')} `}
          <AppText variant="caption" weight="bold" color="ivory">
            {t(`astro.yoga.${panchang.yoga}`)}
          </AppText>
        </AppText>
      </View>
      {vrat && (
        <View style={[styles.chip, styles.chipVrat]}>
          <AppText variant="caption" style={styles.vratText}>
            {t(vrat)}
          </AppText>
        </View>
      )}
    </View>
  );
}

/** Sunrise → sunset line with Rahu Kaal marked where it falls in the day. */
function DayTimeline({ panchang }: { panchang: Panchang }) {
  const { t } = useTranslation();
  const rise = Date.parse(panchang.sunrise);
  const span = Date.parse(panchang.sunset) - rise;
  const at = (iso: string) => Math.min(Math.max((Date.parse(iso) - rise) / span, 0), 1);
  const rahuStart = at(panchang.rahuKaal.start);
  const rahuWidth = Math.max(at(panchang.rahuKaal.end) - rahuStart, 0.02);
  const rahu = t('panchang.range', {
    from: wallTime(panchang.rahuKaal.start),
    to: wallTime(panchang.rahuKaal.end),
  });
  return (
    <View
      style={styles.timeline}
      accessible
      accessibilityLabel={t('home.dayTimeline', {
        sunrise: wallTime(panchang.sunrise),
        rahu,
        sunset: wallTime(panchang.sunset),
      })}
    >
      <View style={styles.track}>
        <View style={styles.line} />
        <View
          style={[
            styles.rahuBar,
            { left: `${(rahuStart * 100).toFixed(1)}%`, width: `${(rahuWidth * 100).toFixed(1)}%` },
          ]}
        />
        <View style={styles.sunrise} />
        <View style={styles.sunset} />
      </View>
      <View style={styles.timeRow}>
        <View>
          <AppText variant="caption" color="lavender" style={styles.timeLabel}>
            {t('panchang.sunrise')}
          </AppText>
          <AppText weight="bold" color="ivory" style={styles.timeValue}>
            {wallTime(panchang.sunrise)}
          </AppText>
        </View>
        <View style={styles.center}>
          <AppText variant="caption" color="lavender" style={styles.timeLabel}>
            {t('panchang.rahuKaal')}
          </AppText>
          <AppText weight="bold" style={[styles.timeValue, { color: RAHU_TEXT }]}>
            {rahu}
          </AppText>
        </View>
        <View style={styles.end}>
          <AppText variant="caption" color="lavender" style={styles.timeLabel}>
            {t('panchang.sunset')}
          </AppText>
          <AppText weight="bold" color="ivory" style={styles.timeValue}>
            {wallTime(panchang.sunset)}
          </AppText>
        </View>
      </View>
    </View>
  );
}

/** Navy top of Home: greeting, today's date with tithi and Moon, Panchang highlights. */
export function TodayHero({ topInset }: { topInset: number }) {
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

  return (
    <View style={[styles.hero, { paddingTop: topInset }]}>
      <Backdrop />
      <OfflineBanner />
      <Header />
      <DateBlock panchang={p} now={today} />

      {place === null ? (
        <AppText color="lavender" style={styles.message}>
          {t('panchang.homeSetPlace')}
        </AppText>
      ) : p ? (
        <>
          <Chips panchang={p} />
          <DayTimeline panchang={p} />
          {choghadiya && <ChoghadiyaCard now={choghadiya.current} next={choghadiya.next} />}
        </>
      ) : query.isError ? (
        <AppText color="lavender" style={styles.message}>
          {errorMessage(query.error, t)}
        </AppText>
      ) : (
        <ActivityIndicator color={colors.gold} style={styles.loading} />
      )}

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          onPress={openPanchang}
          style={({ pressed }) => [styles.cityButton, pressed && styles.pressed]}
        >
          <Ionicons name="location-outline" size={14} color={colors.gold} />
          <AppText variant="caption" color="ivory" numberOfLines={1} style={styles.cityText}>
            {place
              ? t('home.changeCity', { place: place.placeName.split(',')[0] })
              : t('panchang.choosePlace')}
          </AppText>
        </Pressable>
        {place !== null && (
          <Pressable
            accessibilityRole="link"
            onPress={openPanchang}
            hitSlop={8}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <AppText variant="caption" weight="bold" color="gold">
              {`${t('home.fullPanchang')} →`}
            </AppText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.night,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    paddingBottom: 22,
    overflow: 'hidden',
  },
  backdrop: { position: 'absolute', top: 0, right: 0 },
  flex: { flex: 1, minWidth: 0 },
  header: {
    paddingTop: 12,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  hello: { letterSpacing: 0.4 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.gold,
    backgroundColor: colors.nightRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { lineHeight: 26 },
  dateRow: {
    marginTop: 22,
    marginHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  dayNumber: { lineHeight: 70, includeFontPadding: false },
  monthLine: { fontSize: 15 },
  chips: { marginTop: 16, marginHorizontal: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(248,246,240,0.1)',
  },
  chipVrat: { backgroundColor: 'rgba(214,174,104,0.2)' },
  vratText: { color: '#F3DDB0' },
  timeline: {
    marginTop: 18,
    marginHorizontal: 20,
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderRadius: 22,
    backgroundColor: 'rgba(248,246,240,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(248,246,240,0.12)',
  },
  track: { height: 28 },
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 13,
    height: 2,
    backgroundColor: 'rgba(248,246,240,0.2)',
  },
  rahuBar: { position: 'absolute', top: 9, height: 10, borderRadius: 5, backgroundColor: RAHU },
  sunrise: {
    position: 'absolute',
    left: 0,
    top: 7,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.gold,
  },
  sunset: {
    position: 'absolute',
    right: 0,
    top: 7,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: colors.night,
  },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  center: { alignItems: 'center' },
  end: { alignItems: 'flex-end' },
  timeLabel: { fontSize: 12 },
  timeValue: { fontSize: 14 },
  choghadiya: {
    marginTop: 10,
    marginHorizontal: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toneGood: { backgroundColor: 'rgba(214,174,104,0.1)', borderColor: 'rgba(214,174,104,0.28)' },
  toneNeutral: { backgroundColor: 'rgba(248,246,240,0.06)', borderColor: 'rgba(248,246,240,0.12)' },
  toneBad: { backgroundColor: 'rgba(214,96,80,0.12)', borderColor: 'rgba(232,140,120,0.3)' },
  goodText: { color: '#E3C690' },
  neutralText: { color: colors.lavender },
  badText: { color: RAHU_TEXT },
  choghadiyaName: { fontSize: 16 },
  qualityChip: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 1 },
  qualityText: { fontSize: 11 },
  message: { marginTop: 16, marginHorizontal: 20 },
  loading: { marginVertical: 24 },
  footer: {
    marginTop: 14,
    marginHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  cityButton: {
    minHeight: 40,
    flexShrink: 1,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.5)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cityText: { flexShrink: 1 },
  pressed: { opacity: 0.7 },
});
