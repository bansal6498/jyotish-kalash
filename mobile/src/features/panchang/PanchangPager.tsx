import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useRef, useState, type ReactNode } from 'react';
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
  wallDate,
  wallTime,
  type ChoghadiyaPeriod,
  type ChoghadiyaQuality,
  type Panchang,
  type TimeWindow,
} from '@/features/astrology/types';
import { useEffectivePanchangPlace } from '@/features/astrology/usePanchangPlace';
import { SerifText } from '@/features/home/ui';
import { PlaceField } from '@/features/places/PlaceField';
import { addDays, formatShortDate, fromIsoDate, toIsoDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { useNow } from '@/lib/useNow';
import { colors } from '@/theme';

const TONE: Record<ChoghadiyaQuality, { bar: string; text: string; bg: string }> = {
  good: { bar: colors.gold, text: '#E3C690', bg: 'rgba(214,174,104,0.1)' },
  neutral: { bar: colors.lavenderMuted, text: colors.lavender, bg: 'rgba(248,246,240,0.05)' },
  bad: { bar: '#E88C78', text: '#F2B6A8', bg: 'rgba(214,96,80,0.1)' },
};

/** Faint gold rings, as behind the Home hero. */
function Backdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={300} height={260} viewBox="0 0 300 260" style={styles.backdrop}>
        <G fill="none" stroke={colors.gold} strokeOpacity={0.12}>
          <Circle cx={260} cy={60} r={70} />
          <Circle cx={260} cy={60} r={100} />
          <Circle cx={260} cy={60} r={130} strokeDasharray="2 6" />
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

/** One Choghadiya cell: tone bar, name, time range; the running one is ringed in gold. */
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
        { backgroundColor: tone.bg },
        past && styles.cellPast,
        running && styles.cellNow,
      ]}
    >
      <View style={[styles.bar, { backgroundColor: tone.bar }]} />
      <View style={styles.flex}>
        <View style={styles.nameRow}>
          <AppText weight="bold" numberOfLines={1} style={[styles.name, { color: tone.text }]}>
            {name}
          </AppText>
          {running && (
            <View style={styles.nowTag}>
              <AppText weight="bold" color="night" style={styles.nowText}>
                {t('choghadiya.now')}
              </AppText>
            </View>
          )}
        </View>
        <AppText color="lavender" style={styles.time}>
          {t('panchang.range', { from, to })}
        </AppText>
      </View>
    </View>
  );
}

function ColumnHead({ night, from, to }: { night: boolean; from: string; to: string | null }) {
  const { t } = useTranslation();
  return (
    <View style={styles.head}>
      <View style={styles.headIcon}>
        <Ionicons name={night ? 'moon-outline' : 'sunny-outline'} size={15} color={colors.gold} />
      </View>
      <View style={styles.flex}>
        <AppText weight="bold" color="ivory" style={styles.headTitle}>
          {t(night ? 'choghadiya.night' : 'choghadiya.day')}
        </AppText>
        <AppText color="lavenderMuted" style={styles.headTime}>
          {to ? t('panchang.range', { from, to }) : from}
        </AppText>
      </View>
    </View>
  );
}

/** Day and night Choghadiya side by side, eight rows each, stretched to the space left. */
function Table({ panchang: p, now }: { panchang: Panchang; now: number }) {
  const day = p.choghadiya.filter((c) => !c.isNight);
  const night = p.choghadiya.filter((c) => c.isNight);
  const rows = Math.max(day.length, night.length);
  return (
    <View style={styles.flex}>
      <View style={styles.row}>
        <ColumnHead night={false} from={wallTime(p.sunrise)} to={wallTime(p.sunset)} />
        <ColumnHead
          night
          from={wallTime(p.sunset)}
          to={p.nextSunrise ? wallTime(p.nextSunrise) : null}
        />
      </View>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.row, styles.flex]}>
          <Cell period={day[i]} now={now} />
          <Cell period={night[i]} now={now} />
        </View>
      ))}
    </View>
  );
}

function Legend() {
  const { t } = useTranslation();
  return (
    <View style={styles.legend}>
      {(['good', 'neutral', 'bad'] as const).map((q) => (
        <View key={q} style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: TONE[q].bar }]} />
          <AppText color="lavender" style={styles.legendText}>
            {t(`panchang.choghadiyaQuality.${q}`)}
          </AppText>
        </View>
      ))}
    </View>
  );
}

// ---------- Panchang page ----------

function DetailRow({
  label,
  value,
  detail,
  tone = 'ivory',
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: 'ivory' | 'good' | 'bad';
}) {
  const valueStyle = tone === 'good' ? styles.goodValue : tone === 'bad' ? styles.badValue : null;
  return (
    <View style={styles.detailRow} accessible>
      <AppText color="lavender" style={styles.detailLabel}>
        {label}
      </AppText>
      <View style={styles.detailRight}>
        <AppText weight="bold" color="ivory" align="right" style={[styles.detailValue, valueStyle]}>
          {value}
        </AppText>
        {detail !== undefined && (
          <AppText color="lavenderMuted" align="right" style={styles.detailSub}>
            {detail}
          </AppText>
        )}
      </View>
    </View>
  );
}

function Section({
  title,
  icon,
  tone = 'plain',
  children,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone?: 'plain' | 'good' | 'bad';
  children: ReactNode;
}) {
  const toneStyle =
    tone === 'good' ? styles.sectionGood : tone === 'bad' ? styles.sectionBad : null;
  const iconColor = tone === 'bad' ? TONE.bad.bar : colors.gold;
  return (
    <View style={[styles.section, toneStyle]}>
      <View style={styles.sectionHead}>
        <Ionicons name={icon} size={16} color={iconColor} />
        <AppText weight="bold" color="ivory" accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

/** The day's Panchang: tithi up top, then the five limbs, then good and bad times. */
function PanchangPage({ panchang: p, placeName }: { panchang: Panchang; placeName: string }) {
  const { t } = useTranslation();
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

  return (
    <>
      <View style={styles.summary}>
        <SerifText size={26} color="ivory" numberOfLines={1}>
          {t(`astro.tithi.${tithiKey(p.tithi.number)}`)}
        </SerifText>
        <AppText color="lavender" style={styles.summarySub}>
          {`${p.isAdhikaMonth ? t('panchang.adhika', { month }) : month} · ${t(`astro.paksha.${p.paksha}`)}`}
        </AppText>
        <View style={styles.sunRow}>
          <View style={styles.sunItem}>
            <Ionicons name="sunny-outline" size={16} color={colors.gold} />
            <AppText color="lavender" style={styles.sunLabel}>
              {t('panchang.sunrise')}
            </AppText>
            <AppText weight="bold" color="ivory" style={styles.sunTime}>
              {wallTime(p.sunrise)}
            </AppText>
          </View>
          <View style={styles.sunDivider} />
          <View style={styles.sunItem}>
            <Ionicons name="moon-outline" size={16} color={colors.gold} />
            <AppText color="lavender" style={styles.sunLabel}>
              {t('panchang.sunset')}
            </AppText>
            <AppText weight="bold" color="ivory" style={styles.sunTime}>
              {wallTime(p.sunset)}
            </AppText>
          </View>
        </View>
      </View>

      <Section title={t('panchang.title')} icon="book-outline">
        <DetailRow label={t('panchang.vara')} value={t(`astro.weekday.${p.vara}`)} />
        <DetailRow
          label={t('panchang.tithi')}
          value={t(`astro.tithi.${tithiKey(p.tithi.number)}`)}
          detail={until(p.tithi.endsAt)}
        />
        <DetailRow
          label={t('panchang.nakshatra')}
          value={t(`astro.nakshatra.${p.nakshatra.nakshatra}`)}
          detail={until(p.nakshatra.endsAt)}
        />
        <DetailRow
          label={t('panchang.yoga')}
          value={t(`astro.yoga.${p.yoga}`)}
          detail={t('panchang.atSunrise')}
        />
        <DetailRow
          label={t('panchang.karana')}
          value={t(`astro.karana.${p.karana}`)}
          detail={t('panchang.atSunrise')}
        />
        <DetailRow label={t('panchang.paksha')} value={t(`astro.paksha.${p.paksha}`)} />
        <DetailRow
          label={t('panchang.month')}
          value={p.isAdhikaMonth ? t('panchang.adhika', { month }) : month}
        />
      </Section>

      <Section title={t('panchang.auspicious')} icon="sparkles-outline" tone="good">
        <DetailRow
          label={t('panchang.abhijit')}
          value={p.abhijit ? range(p.abhijit) : t('panchang.abhijitNone')}
          tone="good"
        />
      </Section>

      <Section title={t('panchang.inauspicious')} icon="alert-circle-outline" tone="bad">
        <DetailRow label={t('panchang.rahuKaal')} value={range(p.rahuKaal)} tone="bad" />
        <DetailRow label={t('panchang.yamaganda')} value={range(p.yamaganda)} tone="bad" />
        <DetailRow label={t('panchang.gulika')} value={range(p.gulika)} tone="bad" />
      </Section>

      <AppText color="lavenderMuted" align="center" style={styles.note}>
        {t('panchang.timesNote', { place: placeName })}
      </AppText>
    </>
  );
}

// ---------- Screen ----------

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

  const initialIndex = TABS.indexOf(initial);
  const [page, setPage] = useState(initialIndex);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const list = useRef<FlatList<PanchangTab>>(null);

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
    setPage(i);
    list.current?.scrollToIndex({ index: i, animated: true });
  };

  const status = (() => {
    if (place === null) {
      return (
        <View style={styles.message}>
          <AppText color="lavender" align="center">
            {t('choghadiya.setPlace')}
          </AppText>
        </View>
      );
    }
    if (p !== undefined) return null;
    return query.isError ? (
      <View style={styles.message}>
        <AppText color="lavender" align="center">
          {errorMessage(query.error, t)}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => void query.refetch()}
          style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
        >
          <AppText weight="bold" color="gold">
            {t('common.retry')}
          </AppText>
        </Pressable>
      </View>
    ) : (
      <View style={styles.message}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  })();

  const renderPage = (tab: PanchangTab) => {
    if (!size) return null;
    const pageSize = { width: size.width, height: size.height };
    if (tab === 'panchang') {
      return (
        <ScrollView
          style={pageSize}
          contentContainerStyle={styles.panchangContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
              tintColor={colors.gold}
              colors={[colors.gold]}
              progressBackgroundColor={colors.nightRaised}
            />
          }
        >
          {status ?? (p && place && <PanchangPage panchang={p} placeName={place.placeName} />)}
        </ScrollView>
      );
    }
    return (
      <View style={pageSize}>
        <View style={styles.table}>
          {status ??
            (p && p.choghadiya.length === 0 ? (
              <View style={styles.message}>
                <AppText color="lavender" align="center">
                  {t('choghadiya.noData')}
                </AppText>
              </View>
            ) : (
              p && (
                <>
                  <Table panchang={p} now={now} />
                  <Legend />
                </>
              )
            ))}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Backdrop />

      <View style={styles.header}>
        <RoundButton icon="arrow-back" label={t('common.back')} onPress={() => router.back()} />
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
            onScroll={(e) => {
              const i = Math.round(e.nativeEvent.contentOffset.x / size.width);
              if (i !== page && i >= 0 && i < TABS.length) setPage(i);
            }}
            scrollEventThrottle={32}
            renderItem={({ item }) => renderPage(item)}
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

const PANEL_BG = 'rgba(248,246,240,0.06)';
const PANEL_BORDER = 'rgba(248,246,240,0.12)';

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.night, paddingBottom: 12 },
  backdrop: { position: 'absolute', top: 0, right: 0 },
  flex: { flex: 1, minWidth: 0 },
  header: {
    paddingTop: 10,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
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
  todayPill: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  todayPillActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  todayPillQuiet: {
    backgroundColor: 'rgba(214,174,104,0.14)',
    borderColor: 'rgba(214,174,104,0.4)',
  },
  todayText: { fontSize: 13.5 },
  selectors: { flexDirection: 'row', gap: 10, marginTop: 16, marginHorizontal: 20 },
  chip: {
    height: 56,
    borderRadius: 28,
    backgroundColor: PANEL_BG,
    borderWidth: 1,
    borderColor: PANEL_BORDER,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateChip: { flex: 1.25, paddingHorizontal: 11, gap: 4 },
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
  pager: { flex: 1, marginTop: 14 },
  tabs: {
    flex: 1,
    height: 40,
    padding: 3,
    borderRadius: 20,
    flexDirection: 'row',
    backgroundColor: PANEL_BG,
    borderWidth: 1,
    borderColor: PANEL_BORDER,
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
  panchangContent: { paddingHorizontal: 20, paddingBottom: 16, gap: 12, flexGrow: 1 },
  summary: {
    padding: 16,
    borderRadius: 24,
    backgroundColor: PANEL_BG,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.28)',
  },
  summarySub: { fontSize: 13.5, marginTop: -2 },
  sunRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: PANEL_BORDER,
  },
  sunItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  sunDivider: { width: 1, height: 22, backgroundColor: PANEL_BORDER, marginHorizontal: 12 },
  sunLabel: { fontSize: 13 },
  sunTime: { fontSize: 15, marginLeft: 'auto' },
  section: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    borderRadius: 20,
    backgroundColor: PANEL_BG,
    borderWidth: 1,
    borderColor: PANEL_BORDER,
  },
  sectionGood: { backgroundColor: TONE.good.bg, borderColor: 'rgba(214,174,104,0.3)' },
  sectionBad: { backgroundColor: TONE.bad.bg, borderColor: 'rgba(232,140,120,0.3)' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  sectionTitle: { fontSize: 15 },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: PANEL_BORDER,
  },
  detailLabel: { fontSize: 13.5, lineHeight: 20, flexShrink: 0 },
  detailRight: { flex: 1, minWidth: 0 },
  detailValue: { fontSize: 14.5, lineHeight: 20 },
  detailSub: { fontSize: 12, lineHeight: 16 },
  goodValue: { color: TONE.good.text },
  badValue: { color: TONE.bad.text },
  note: { fontSize: 12, marginTop: 4 },
  table: {
    flex: 1,
    marginHorizontal: 20,
    marginBottom: 4,
    paddingHorizontal: 10,
    paddingTop: 12,
    paddingBottom: 10,
    borderRadius: 24,
    backgroundColor: PANEL_BG,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.28)',
  },
  row: { flexDirection: 'row', gap: 8, marginBottom: 7 },
  head: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
    paddingBottom: 6,
  },
  headIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(214,174,104,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTitle: { fontSize: 14.5, lineHeight: 19 },
  headTime: { fontSize: 11.5, lineHeight: 15 },
  cell: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
  },
  cellPast: { opacity: 0.45 },
  cellNow: {
    borderColor: colors.gold,
    boxShadow: '0 0 0 3px rgba(214,174,104,0.16)',
  },
  bar: { width: 4, alignSelf: 'stretch' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 15, lineHeight: 20, flexShrink: 1 },
  nowTag: {
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: colors.gold,
  },
  nowText: { fontSize: 10, lineHeight: 15 },
  time: { fontSize: 12.5, lineHeight: 17 },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingTop: 4,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11.5 },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
  retry: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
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
  pressed: { opacity: 0.75 },
});
