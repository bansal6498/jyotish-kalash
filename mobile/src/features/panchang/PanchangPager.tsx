import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { useDateTimePicker } from '@/components/DateTimePickerSheet';
import { usePanchang } from '@/features/astrology/api';
import { tithiKey } from '@/features/astrology/labels';
import {
  WEEKDAYS,
  choghadiyaQuality,
  currentChoghadiya,
  wallDate,
  wallTime,
  type ChoghadiyaPeriod,
  type ChoghadiyaQuality,
  type Panchang,
  type TimeWindow,
} from '@/features/astrology/types';
import { useEffectivePanchangPlace } from '@/features/astrology/usePanchangPlace';
import { Gradient, SerifText } from '@/features/home/ui';
import { PlaceField } from '@/features/places/PlaceField';
import { addDays, formatShortDate, fromIsoDate, toIsoDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { goBack } from '@/lib/navHistory';
import { useNow } from '@/lib/useNow';
import { colors } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

// Status colours on ivory (design system: good = green, neutral = gold, bad = rose).
const ROSE = '#B8475A';
const ROSE_SOFT = '#FBE9EC';
const GREEN = colors.success;
const GREEN_SOFT = colors.successSoft;

const TONE: Record<ChoghadiyaQuality, { bar: string; name: string; bg: string; dot: string }> = {
  good: { bar: GREEN, name: '#1E6B2A', bg: GREEN_SOFT, dot: GREEN },
  neutral: { bar: colors.gold, name: colors.goldDeep, bg: colors.goldWash, dot: colors.gold },
  bad: { bar: ROSE, name: '#A23447', bg: ROSE_SOFT, dot: ROSE },
};

// Light versions for the navy hero.
const TONE_ON_NAVY: Record<ChoghadiyaQuality, string> = {
  good: '#8FD3A4',
  neutral: '#E3C690',
  bad: '#F2B6A8',
};

// ---------- Small pieces ----------

/** Faint gold rings and a few stars, as behind the Home hero. */
function HeroSky() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={320} height={260} viewBox="0 0 320 260" style={styles.rings}>
        <G fill="none" stroke={colors.gold} strokeOpacity={0.14}>
          <Circle cx={280} cy={60} r={70} />
          <Circle cx={280} cy={60} r={105} />
          <Circle cx={280} cy={60} r={140} strokeDasharray="2 6" />
        </G>
        <G fill={colors.ivory}>
          <Circle cx={40} cy={30} r={1.4} opacity={0.6} />
          <Circle cx={150} cy={18} r={1.1} opacity={0.5} />
          <Circle cx={205} cy={120} r={1.3} opacity={0.45} />
          <Circle cx={95} cy={150} r={1} opacity={0.4} />
        </G>
      </Svg>
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  small = false,
}: {
  icon: 'arrow-back' | 'chevron-back' | 'chevron-forward';
  label: string;
  onPress: () => void;
  small?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={small ? 6 : 4}
      style={({ pressed }) => [styles.round, small && styles.roundSmall, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={small ? 16 : 20} color={colors.gold} />
    </Pressable>
  );
}

/** Back to today: solid gold while another date is shown, quiet when today is already on screen. */
function TodayPill({ isToday, onPress }: { isToday: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isToday }}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.todayPill,
        isToday ? styles.todayPillQuiet : styles.todayPillActive,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name="today-outline" size={15} color={isToday ? colors.gold : colors.night} />
      <AppText weight="bold" color={isToday ? 'gold' : 'night'} style={styles.todayText}>
        {t('choghadiya.today')}
      </AppText>
    </Pressable>
  );
}

export type PanchangTab = 'panchang' | 'chogadia';
const TABS: PanchangTab[] = ['panchang', 'chogadia'];

/** Panchang | Chogadia switch; follows the swipe and jumps on tap. */
function TabSwitch({ active, onPick }: { active: number; onPick: (i: number) => void }) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {TABS.map((tab, i) => (
        <Pressable
          key={tab}
          accessibilityRole="tab"
          accessibilityState={{ selected: active === i }}
          onPress={() => onPick(i)}
          style={[styles.tab, active === i && styles.tabActive]}
        >
          <AppText
            weight="bold"
            color={active === i ? 'night' : 'lavender'}
            numberOfLines={1}
            style={styles.tabText}
          >
            {t(tab === 'panchang' ? 'panchang.title' : 'choghadiya.title')}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

/** "Chogadia now: Labh · till 09:34" strip in the hero, only while today is shown. */
function NowStrip({ period }: { period: ChoghadiyaPeriod }) {
  const { t } = useTranslation();
  const quality = choghadiyaQuality(period.name);
  const color = TONE_ON_NAVY[quality];
  const name = t(`panchang.choghadiyaName.${period.name}`);
  const qualityLabel = t(`panchang.choghadiyaQuality.${quality}`);
  return (
    <View
      accessible
      accessibilityLabel={t('panchang.choghadiyaNowA11y', {
        name,
        quality: qualityLabel,
        time: wallTime(period.end),
      })}
      style={styles.nowStrip}
    >
      <View style={[styles.nowDotHalo, { borderColor: color }]}>
        <View style={[styles.nowDot, { backgroundColor: color }]} />
      </View>
      <AppText color="lavender" style={styles.nowLabel}>
        {t('panchang.choghadiyaNow')}
      </AppText>
      <AppText weight="bold" style={[styles.nowName, { color }]} numberOfLines={1}>
        {name}
      </AppText>
      <AppText color="lavender" style={styles.nowUntil} numberOfLines={1}>
        {t('panchang.until', { time: wallTime(period.end) })}
      </AppText>
    </View>
  );
}

// ---------- Panchang page ----------

/** One fact tile: tinted icon well, label, value, optional detail. */
function FactTile({
  icon,
  accent,
  label,
  value,
  detail,
  width,
}: {
  icon: IconName;
  accent: string;
  label: string;
  value: string;
  detail?: string | undefined;
  width: number | `${number}%`;
}) {
  return (
    <View accessible style={[styles.tile, { width }]}>
      <View style={styles.tileHead}>
        <View style={[styles.tileIcon, { backgroundColor: `${accent}1F` }]}>
          <Ionicons name={icon} size={16} color={accent} />
        </View>
        <AppText color="inkMuted" style={[styles.flex, styles.tileLabel]} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <AppText weight="bold" color="ink" style={styles.tileValue} numberOfLines={2}>
        {value}
      </AppText>
      {detail !== undefined && (
        <AppText color="inkMuted" style={styles.tileDetail} numberOfLines={2}>
          {detail}
        </AppText>
      )}
    </View>
  );
}

/** White card listing time windows, each in a tinted pill (green for good, rose for avoid). */
function TimesCard({
  title,
  icon,
  good,
  rows,
}: {
  title: string;
  icon: IconName;
  good: boolean;
  rows: { label: string; value: string }[];
}) {
  const accent = good ? GREEN : ROSE;
  const soft = good ? GREEN_SOFT : ROSE_SOFT;
  return (
    <View style={styles.card}>
      <View style={[styles.cardAccent, { backgroundColor: accent }]} />
      <View style={styles.cardHead}>
        <View style={[styles.cardIcon, { backgroundColor: soft }]}>
          <Ionicons name={icon} size={17} color={accent} />
        </View>
        <AppText weight="bold" color="ink" accessibilityRole="header" style={styles.cardTitle}>
          {title}
        </AppText>
      </View>
      {rows.map((r) => (
        <View key={r.label} accessible style={styles.timeRow}>
          <AppText color="ink" style={styles.timeLabel} numberOfLines={2}>
            {r.label}
          </AppText>
          <View style={[styles.timePill, { backgroundColor: soft }]}>
            <AppText weight="bold" style={[styles.timeValue, { color: accent }]}>
              {r.value}
            </AppText>
          </View>
        </View>
      ))}
    </View>
  );
}

/** The day's Panchang: tithi feature card, six fact tiles, then good and bad times. */
function PanchangPage({ panchang: p, placeName }: { panchang: Panchang; placeName: string }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  // Two tiles per row on phones; one per row on very narrow screens or with large text.
  const tileWidth = width >= 340 ? '48%' : '100%';
  const until = (iso: string | null) => {
    if (iso === null) return undefined;
    const time = wallTime(iso);
    return wallDate(iso) > p.date
      ? t('panchang.untilNextDay', { time })
      : t('panchang.until', { time });
  };
  const range = (w: TimeWindow) =>
    t('panchang.range', { from: wallTime(w.start), to: wallTime(w.end) });
  const month = t(`astro.month.${p.lunarMonth}`);
  const monthLabel = p.isAdhikaMonth ? t('panchang.adhika', { month }) : month;
  const tithi = t(`astro.tithi.${tithiKey(p.tithi.number)}`);

  return (
    <>
      <View style={styles.feature}>
        <Gradient colors={['#2B2A6B', '#1F2150', colors.nightBar]} angle={160} />
        <View style={styles.featureTop}>
          <View style={styles.medallion}>
            <View style={styles.medallionGlow} />
            <Ionicons name="moon" size={28} color={colors.gold} />
          </View>
          <View style={styles.flex}>
            <AppText weight="bold" color="gold" style={styles.eyebrow}>
              {t('panchang.tithi').toUpperCase()}
            </AppText>
            <SerifText size={26} color="ivory" numberOfLines={1} adjustsFontSizeToFit>
              {tithi}
            </SerifText>
            {p.tithi.endsAt !== null && (
              <AppText color="lavender" style={styles.featureSub}>
                {until(p.tithi.endsAt)}
              </AppText>
            )}
          </View>
        </View>
        <View style={styles.featureChips}>
          <View style={styles.infoChip}>
            <AppText color="ivory" weight="bold" style={styles.infoChipText}>
              {monthLabel}
            </AppText>
          </View>
          <View style={styles.infoChip}>
            <AppText color="ivory" weight="bold" style={styles.infoChipText}>
              {t(`astro.paksha.${p.paksha}`)}
            </AppText>
          </View>
        </View>
        <View style={styles.sunPanel}>
          <View style={styles.sunItem}>
            <View style={styles.sunIcon}>
              <Ionicons name="sunny" size={16} color={colors.gold} />
            </View>
            <View>
              <AppText color="lavender" style={styles.sunLabel}>
                {t('panchang.sunrise')}
              </AppText>
              <AppText weight="bold" color="ivory" style={styles.sunTime}>
                {wallTime(p.sunrise)}
              </AppText>
            </View>
          </View>
          <View style={styles.sunDivider} />
          <View style={styles.sunItem}>
            <View style={styles.sunIcon}>
              <Ionicons name="partly-sunny-outline" size={16} color={colors.gold} />
            </View>
            <View>
              <AppText color="lavender" style={styles.sunLabel}>
                {t('panchang.sunset')}
              </AppText>
              <AppText weight="bold" color="ivory" style={styles.sunTime}>
                {wallTime(p.sunset)}
              </AppText>
            </View>
          </View>
        </View>
      </View>

      <SerifText size={22} color="ink" accessibilityRole="header" style={styles.sectionTitle}>
        {t('panchang.title')}
      </SerifText>
      <View style={styles.grid}>
        <FactTile
          width={tileWidth}
          icon="calendar-outline"
          accent={colors.goldDeep}
          label={t('panchang.vara')}
          value={t(`astro.weekday.${p.vara}`)}
        />
        <FactTile
          width={tileWidth}
          icon="star-outline"
          accent={colors.violet}
          label={t('panchang.nakshatra')}
          value={t(`astro.nakshatra.${p.nakshatra.nakshatra}`)}
          detail={until(p.nakshatra.endsAt)}
        />
        <FactTile
          width={tileWidth}
          icon="infinite-outline"
          accent="#2F8F7A"
          label={t('panchang.yoga')}
          value={t(`astro.yoga.${p.yoga}`)}
          detail={t('panchang.atSunrise')}
        />
        <FactTile
          width={tileWidth}
          icon="contrast-outline"
          accent="#C25B7A"
          label={t('panchang.karana')}
          value={t(`astro.karana.${p.karana}`)}
          detail={t('panchang.atSunrise')}
        />
        <FactTile
          width={tileWidth}
          icon="moon-outline"
          accent={colors.nightRaised}
          label={t('panchang.paksha')}
          value={t(`astro.paksha.${p.paksha}`)}
        />
        <FactTile
          width={tileWidth}
          icon="calendar-number-outline"
          accent="#B7791F"
          label={t('panchang.month')}
          value={monthLabel}
        />
      </View>

      <TimesCard
        title={t('panchang.auspicious')}
        icon="sparkles-outline"
        good
        rows={[
          {
            label: t('panchang.abhijit'),
            value: p.abhijit ? range(p.abhijit) : t('panchang.abhijitNone'),
          },
        ]}
      />
      <TimesCard
        title={t('panchang.inauspicious')}
        icon="alert-circle-outline"
        good={false}
        rows={[
          { label: t('panchang.rahuKaal'), value: range(p.rahuKaal) },
          { label: t('panchang.yamaganda'), value: range(p.yamaganda) },
          { label: t('panchang.gulika'), value: range(p.gulika) },
        ]}
      />

      <AppText color="inkMuted" align="center" style={styles.note}>
        {t('panchang.timesNote', { place: placeName })}
      </AppText>
    </>
  );
}

// ---------- Chogadia page ----------

/** One Chogadia cell: tinted by quality; the running one turns navy and gold. */
function Cell({ period, now }: { period: ChoghadiyaPeriod | undefined; now: number }) {
  const { t } = useTranslation();
  if (!period) return <View style={styles.cell} />;
  const quality = choghadiyaQuality(period.name);
  const tone = TONE[quality];
  const running = Date.parse(period.start) <= now && now < Date.parse(period.end);
  const past = Date.parse(period.end) <= now;
  const name = t(`panchang.choghadiyaName.${period.name}`);
  const from = wallTime(period.start);
  const to = wallTime(period.end);
  return (
    <View
      accessible
      accessibilityLabel={t('choghadiya.cellA11y', {
        name,
        quality: t(`panchang.choghadiyaQuality.${quality}`),
        from,
        to,
      })}
      accessibilityState={{ selected: running }}
      style={[
        styles.cell,
        { backgroundColor: running ? colors.night : tone.bg },
        past && styles.cellPast,
        running && styles.cellNow,
      ]}
    >
      <View style={[styles.bar, { backgroundColor: running ? colors.gold : tone.bar }]} />
      <View style={styles.flex}>
        <View style={styles.nameRow}>
          <AppText
            weight="bold"
            numberOfLines={1}
            style={[styles.cellName, { color: running ? colors.gold : tone.name }]}
          >
            {name}
          </AppText>
          {running && (
            <View style={styles.nowTag}>
              <AppText weight="bold" color="night" style={styles.nowTagText}>
                {t('choghadiya.now')}
              </AppText>
            </View>
          )}
        </View>
        <AppText color={running ? 'ivory' : 'inkMuted'} numberOfLines={1} style={styles.cellTime}>
          {t('panchang.range', { from, to })}
        </AppText>
      </View>
    </View>
  );
}

/** Day header in pale gold with a sun; night header in navy with a moon. */
function ColumnHead({ night, from, to }: { night: boolean; from: string; to: string | null }) {
  const { t } = useTranslation();
  return (
    <View style={[styles.head, night ? styles.headNight : styles.headDay]}>
      <Ionicons
        name={night ? 'moon' : 'sunny'}
        size={18}
        color={night ? colors.gold : colors.goldDeep}
      />
      <View style={styles.flex}>
        <AppText
          weight="bold"
          color={night ? 'ivory' : 'ink'}
          numberOfLines={1}
          style={styles.headTitle}
        >
          {t(night ? 'choghadiya.night' : 'choghadiya.day')}
        </AppText>
        <AppText color={night ? 'lavender' : 'inkMuted'} numberOfLines={1} style={styles.headTime}>
          {to ? t('panchang.range', { from, to }) : from}
        </AppText>
      </View>
    </View>
  );
}

function Legend() {
  const { t } = useTranslation();
  return (
    <View style={styles.legend}>
      {(['good', 'neutral', 'bad'] as const).map((q) => (
        <View key={q} style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: TONE[q].dot }]} />
          <AppText color="inkMuted" style={styles.legendText}>
            {t(`panchang.choghadiyaQuality.${q}`)}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** Day and night Chogadia side by side, eight rows each. */
function ChogadiaPage({ panchang: p, now }: { panchang: Panchang; now: number }) {
  const day = p.choghadiya.filter((c) => !c.isNight);
  const night = p.choghadiya.filter((c) => c.isNight);
  const rows = Math.max(day.length, night.length);
  return (
    <View style={[styles.card, styles.tableCard]}>
      <View style={styles.row}>
        <ColumnHead night={false} from={wallTime(p.sunrise)} to={wallTime(p.sunset)} />
        <ColumnHead
          night
          from={wallTime(p.sunset)}
          to={p.nextSunrise ? wallTime(p.nextSunrise) : null}
        />
      </View>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.row, styles.cellRow]}>
          <Cell period={day[i]} now={now} />
          <Cell period={night[i]} now={now} />
        </View>
      ))}
      <Legend />
    </View>
  );
}

// ---------- Screen ----------

/**
 * Panchang and Chogadia for one date and city, as two pages side by side: swipe or tap the switch
 * to move between them. `initial` is the page it opens on (Home's Panchang link vs its Chogadia card).
 */
export function PanchangPager({ initial }: { initial: PanchangTab }) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const picker = useDateTimePicker();
  const now = useNow();
  const today = toIsoDate(new Date(now));
  const [date, setDate] = useState(today);
  const { place, setPlace } = useEffectivePanchangPlace();
  const [choosingPlace, setChoosingPlace] = useState(false);
  const query = usePanchang(date, place);
  const p = query.data;
  const weekday = t(`astro.weekday.${WEEKDAYS[fromIsoDate(date).getDay()] ?? 'sunday'}`);
  // "Baran, Rajasthan, India" → "Baran" over "Rajasthan".
  const [city = '', region = ''] = place ? place.placeName.split(',').map((x) => x.trim()) : [];
  const running = p && date === today ? currentChoghadiya(p.choghadiya, now)?.current : undefined;

  const initialIndex = TABS.indexOf(initial);
  const [page, setPage] = useState(initialIndex);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const list = useRef<FlatList<PanchangTab>>(null);
  // While a tab press scrolls the pager, the in-between offsets must not move the tab highlight back.
  const target = useRef<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );

  const onPagerLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || size.width !== width || size.height !== height) setSize({ width, height });
  };
  const goTo = (i: number) => {
    if (i === page) return;
    target.current = i;
    setPage(i);
    list.current?.scrollToIndex({ index: i, animated: true });
  };

  const status = (() => {
    if (place === null) {
      return (
        <View style={styles.message}>
          <Ionicons name="location-outline" size={28} color={colors.goldDeep} />
          <AppText color="inkMuted" align="center">
            {t('choghadiya.setPlace')}
          </AppText>
        </View>
      );
    }
    if (p !== undefined) return null;
    return query.isError ? (
      <View style={styles.message}>
        <AppText color="inkMuted" align="center">
          {errorMessage(query.error, t)}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => void query.refetch()}
          style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
        >
          <AppText weight="bold" color="goldDeep">
            {t('common.retry')}
          </AppText>
        </Pressable>
      </View>
    ) : (
      <View style={styles.message}>
        <ActivityIndicator color={colors.goldDeep} />
      </View>
    );
  })();

  const refresh = (
    <RefreshControl
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      tintColor={colors.goldDeep}
      colors={[colors.night]}
      progressViewOffset={HERO_RADIUS}
    />
  );

  const renderPage = (tab: PanchangTab): ReactNode => {
    if (!size) return null;
    let content: ReactNode = status;
    if (!content && p && place) {
      if (tab === 'panchang') {
        content = <PanchangPage panchang={p} placeName={place.placeName} />;
      } else if (p.choghadiya.length === 0) {
        content = (
          <View style={styles.message}>
            <AppText color="inkMuted" align="center">
              {t('choghadiya.noData')}
            </AppText>
          </View>
        );
      } else {
        content = <ChogadiaPage panchang={p} now={now} />;
      }
    }
    return (
      <ScrollView
        style={{ width: size.width, height: size.height }}
        contentContainerStyle={styles.pageContent}
        showsVerticalScrollIndicator={false}
        refreshControl={refresh}
      >
        {content}
      </ScrollView>
    );
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.hero, { paddingTop: insets.top + 10 }]}>
        <Gradient colors={['#2B2A6B', '#1B1D45', colors.night]} angle={165} />
        <HeroSky />

        <View style={styles.header}>
          <RoundButton icon="arrow-back" label={t('common.back')} onPress={goBack} />
          <TabSwitch active={page} onPick={goTo} />
          <TodayPill isToday={date === today} onPress={() => setDate(today)} />
        </View>

        <View style={styles.selectors}>
          <View style={[styles.chip, styles.dateChip]}>
            <RoundButton
              small
              icon="chevron-back"
              label={t('panchang.prevDay')}
              onPress={() => setDate((d) => addDays(d, -1))}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${formatShortDate(date, i18n.language)}, ${weekday}`}
              accessibilityHint={t('panchang.pickDate')}
              onPress={() =>
                picker.open({
                  mode: 'date',
                  value: fromIsoDate(date),
                  minimumDate: new Date(1900, 0, 1),
                  maximumDate: new Date(2100, 11, 31),
                  onPick: (picked) => setDate(toIsoDate(picked)),
                })
              }
              style={({ pressed }) => [styles.chipBody, pressed && styles.pressed]}
            >
              <AppText weight="bold" color="ivory" numberOfLines={1} style={styles.chipTitle}>
                {formatShortDate(date, i18n.language)}
              </AppText>
              <AppText color="lavender" numberOfLines={1} style={styles.chipSub}>
                {weekday}
              </AppText>
            </Pressable>
            <RoundButton
              small
              icon="chevron-forward"
              label={t('panchang.nextDay')}
              onPress={() => setDate((d) => addDays(d, 1))}
            />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              place ? `${t('panchang.place')}: ${place.placeName}` : t('panchang.choosePlace')
            }
            accessibilityHint={t('panchang.choosePlace')}
            onPress={() => setChoosingPlace(true)}
            style={({ pressed }) => [styles.chip, styles.placeChip, pressed && styles.pressed]}
          >
            <Ionicons name="location" size={16} color={colors.gold} />
            <View style={styles.flex}>
              <AppText weight="bold" color="ivory" numberOfLines={1} style={styles.chipTitle}>
                {place ? city : t('panchang.choosePlace')}
              </AppText>
              {region !== '' && (
                <AppText color="lavender" numberOfLines={1} style={styles.chipSub}>
                  {region}
                </AppText>
              )}
            </View>
            <Ionicons name="chevron-down" size={14} color={colors.lavender} />
          </Pressable>
        </View>

        {running && <NowStrip period={running} />}
      </View>

      <View style={styles.pager} onLayout={onPagerLayout}>
        {size && (
          <FlatList
            ref={list}
            data={TABS}
            keyExtractor={(tab) => tab}
            horizontal
            pagingEnabled
            bounces={false}
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={initialIndex}
            getItemLayout={(_, index) => ({
              length: size.width,
              offset: size.width * index,
              index,
            })}
            onScrollBeginDrag={() => {
              target.current = null;
            }}
            onScroll={(e) => {
              const x = e.nativeEvent.contentOffset.x;
              if (target.current !== null) {
                if (Math.abs(x - target.current * size.width) < 1) target.current = null;
                return;
              }
              const i = Math.round(x / size.width);
              if (i !== page && i >= 0 && i < TABS.length) setPage(i);
            }}
            scrollEventThrottle={32}
            renderItem={({ item }) => <>{renderPage(item)}</>}
            extraData={[p, now, query.isRefetching, status, size]}
          />
        )}
      </View>

      <Modal
        visible={choosingPlace}
        transparent
        animationType="slide"
        onRequestClose={() => setChoosingPlace(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.overlay}
        >
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.sheetHead}>
              <SerifText size={22} accessibilityRole="header" style={styles.flex}>
                {t('panchang.choosePlace')}
              </SerifText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                hitSlop={8}
                onPress={() => setChoosingPlace(false)}
              >
                <Ionicons name="close" size={24} color={colors.ink} />
              </Pressable>
            </View>
            <PlaceField
              label={t('panchang.place')}
              value={null}
              onChange={(picked) => {
                if (picked) {
                  setPlace(picked);
                  setChoosingPlace(false);
                }
              }}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {picker.sheet}
    </View>
  );
}

/** The pages scroll up under the hero's rounded bottom by this much. */
const HERO_RADIUS = 28;
const ON_NAVY_BG = 'rgba(248,246,240,0.07)';
const ON_NAVY_BORDER = 'rgba(248,246,240,0.14)';
const CARD_SHADOW = '0 8px 22px rgba(16,21,43,0.08)';

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.75 },

  // Hero
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomLeftRadius: HERO_RADIUS,
    borderBottomRightRadius: HERO_RADIUS,
    overflow: 'hidden',
    gap: 14,
    zIndex: 1,
  },
  rings: { position: 'absolute', top: 0, right: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.5)',
    backgroundColor: colors.nightRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundSmall: { width: 32, height: 32, borderRadius: 16 },
  tabs: {
    flex: 1,
    height: 40,
    padding: 3,
    borderRadius: 20,
    flexDirection: 'row',
    backgroundColor: 'rgba(16,21,43,0.45)',
    borderWidth: 1,
    borderColor: ON_NAVY_BORDER,
  },
  tab: {
    flex: 1,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  tabActive: { backgroundColor: colors.gold },
  tabText: { fontSize: 13.5 },
  todayPill: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  todayPillActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  todayPillQuiet: {
    backgroundColor: 'rgba(214,174,104,0.14)',
    borderColor: 'rgba(214,174,104,0.4)',
  },
  todayText: { fontSize: 13 },
  selectors: { flexDirection: 'row', gap: 10 },
  chip: {
    height: 54,
    borderRadius: 27,
    backgroundColor: ON_NAVY_BG,
    borderWidth: 1,
    borderColor: ON_NAVY_BORDER,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateChip: { flex: 1.25, paddingHorizontal: 10, gap: 4 },
  placeChip: { flex: 1, paddingLeft: 14, paddingRight: 12, gap: 8 },
  chipBody: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  chipTitle: { fontSize: 14.5, lineHeight: 19 },
  chipSub: { fontSize: 12, lineHeight: 16 },
  nowStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(16,21,43,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.3)',
  },
  nowDotHalo: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nowDot: { width: 8, height: 8, borderRadius: 4 },
  nowLabel: { fontSize: 12.5 },
  nowName: { fontSize: 14.5, flexShrink: 1 },
  nowUntil: { fontSize: 12.5, marginLeft: 'auto' },

  // Pages
  pager: { flex: 1, marginTop: -HERO_RADIUS },
  pageContent: {
    padding: 20,
    paddingTop: 20 + HERO_RADIUS,
    paddingBottom: 28,
    gap: 14,
    flexGrow: 1,
  },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  retry: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },

  // Panchang page
  feature: {
    borderRadius: 24,
    overflow: 'hidden',
    padding: 18,
    gap: 14,
    boxShadow: '0 14px 30px rgba(16,21,43,0.28)',
  },
  featureTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  medallion: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionGlow: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(214,174,104,0.16)',
  },
  eyebrow: { fontSize: 11.5, letterSpacing: 1.2 },
  featureSub: { fontSize: 13 },
  featureChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  infoChip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    justifyContent: 'center',
    backgroundColor: ON_NAVY_BG,
    borderWidth: 1,
    borderColor: ON_NAVY_BORDER,
  },
  infoChipText: { fontSize: 13 },
  sunPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(16,21,43,0.4)',
    borderWidth: 1,
    borderColor: ON_NAVY_BORDER,
  },
  sunItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  sunIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(214,174,104,0.16)',
  },
  sunDivider: { width: 1, height: 30, backgroundColor: ON_NAVY_BORDER, marginHorizontal: 10 },
  sunLabel: { fontSize: 12 },
  sunTime: { fontSize: 17 },
  sectionTitle: { marginTop: 8, marginBottom: -2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    boxShadow: CARD_SHADOW,
    gap: 2,
  },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  tileIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { fontSize: 12.5 },
  tileValue: { fontSize: 15.5, lineHeight: 21 },
  tileDetail: { fontSize: 12, lineHeight: 16 },
  card: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    boxShadow: CARD_SHADOW,
    overflow: 'hidden',
  },
  cardAccent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  cardIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 15.5 },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  timeLabel: { flex: 1, fontSize: 14 },
  timePill: { height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center' },
  timeValue: { fontSize: 13.5 },
  note: { fontSize: 12, marginTop: 2 },

  // Chogadia page
  tableCard: { flexGrow: 1, paddingHorizontal: 10, paddingTop: 10, paddingBottom: 6 },
  row: { flexDirection: 'row', gap: 8 },
  cellRow: { flexGrow: 1, marginTop: 7 },
  head: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
  },
  headDay: { backgroundColor: colors.goldWash },
  headNight: { backgroundColor: colors.night },
  headTitle: { fontSize: 14.5, lineHeight: 19 },
  headTime: { fontSize: 11.5, lineHeight: 15 },
  cell: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    borderRadius: 14,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
  },
  cellPast: { opacity: 0.42 },
  cellNow: { boxShadow: '0 6px 16px rgba(16,21,43,0.3)' },
  bar: { width: 4, alignSelf: 'stretch' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cellName: { fontSize: 15, lineHeight: 20, flexShrink: 1 },
  cellTime: { fontSize: 12.5, lineHeight: 17 },
  nowTag: { paddingHorizontal: 6, borderRadius: 8, backgroundColor: colors.gold },
  nowTagText: { fontSize: 10, lineHeight: 15 },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  legendText: { fontSize: 12 },

  // Place sheet
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(16,21,43,0.6)' },
  sheet: {
    backgroundColor: colors.ivory,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 20,
    paddingHorizontal: 20,
    gap: 12,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
