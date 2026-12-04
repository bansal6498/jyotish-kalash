import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { useDateTimePicker } from '@/components/DateTimePickerSheet';
import { usePanchang } from '@/features/astrology/api';
import {
  WEEKDAYS,
  choghadiyaQuality,
  wallTime,
  type ChoghadiyaPeriod,
  type ChoghadiyaQuality,
  type Panchang,
} from '@/features/astrology/types';
import { useEffectivePanchangPlace } from '@/features/astrology/usePanchangPlace';
import { SerifText } from '@/features/home/ui';
import { PlaceField } from '@/features/places/PlaceField';
import { addDays, formatDisplayDate, fromIsoDate, toIsoDate } from '@/lib/dates';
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
}: {
  icon: 'arrow-back' | 'chevron-back' | 'chevron-forward';
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={20} color={colors.gold} />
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
      style={[styles.cell, { backgroundColor: tone.bg }, running && styles.cellNow]}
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
      <Ionicons name={night ? 'moon-outline' : 'sunny-outline'} size={16} color={colors.gold} />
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

/** Choghadiya for a date and city, all on one screen; opened from the Home hero. */
export default function ChoghadiyaScreen() {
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

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );

  let body;
  if (place === null) {
    body = (
      <View style={styles.message}>
        <AppText color="lavender" align="center">
          {t('choghadiya.setPlace')}
        </AppText>
      </View>
    );
  } else if (p === undefined) {
    body = query.isError ? (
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
  } else if (p.choghadiya.length === 0) {
    body = (
      <View style={styles.message}>
        <AppText color="lavender" align="center">
          {t('choghadiya.noData')}
        </AppText>
      </View>
    );
  } else {
    body = <Table panchang={p} now={now} />;
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Backdrop />

      <View style={styles.header}>
        <RoundButton icon="arrow-back" label={t('common.back')} onPress={() => router.back()} />
        <View style={styles.flex}>
          <SerifText size={26} color="ivory" accessibilityRole="header" numberOfLines={1}>
            {t('choghadiya.title')}
          </SerifText>
          <AppText variant="caption" color="lavender" numberOfLines={1}>
            {t('choghadiya.subtitle')}
          </AppText>
        </View>
      </View>

      <View style={styles.panel}>
        <RoundButton
          icon="chevron-back"
          label={t('panchang.prevDay')}
          onPress={() => setDate((d) => addDays(d, -1))}
        />
        <Pressable
          accessibilityRole="button"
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
          style={({ pressed }) => [styles.dateButton, pressed && styles.pressed]}
        >
          <Ionicons name="calendar-outline" size={18} color={colors.gold} />
          <View>
            <AppText weight="bold" color="ivory" style={styles.dateText}>
              {formatDisplayDate(date, i18n.language)}
            </AppText>
            <AppText variant="caption" color="lavender" style={styles.weekday}>
              {weekday}
            </AppText>
          </View>
        </Pressable>
        <RoundButton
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
        style={({ pressed }) => [styles.panel, styles.placeRow, pressed && styles.pressed]}
      >
        <Ionicons name="location-outline" size={18} color={colors.gold} />
        <AppText color="ivory" numberOfLines={1} style={[styles.flex, styles.placeText]}>
          {place ? place.placeName : t('panchang.choosePlace')}
        </AppText>
        <AppText variant="caption" weight="bold" color="gold">
          {t('common.change')}
        </AppText>
      </Pressable>

      <View style={styles.table}>
        {body}
        {p && p.choghadiya.length > 0 && <Legend />}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: date === today }}
        onPress={() => setDate(today)}
        style={({ pressed }) => [styles.today, pressed && styles.pressed]}
      >
        <Ionicons name="today-outline" size={18} color={colors.night} />
        <AppText weight="bold" color="night" style={styles.todayText}>
          {t('choghadiya.today')}
        </AppText>
      </Pressable>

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
  screen: { flex: 1, backgroundColor: colors.night, paddingBottom: 14 },
  backdrop: { position: 'absolute', top: 0, right: 0 },
  flex: { flex: 1, minWidth: 0 },
  header: {
    paddingTop: 10,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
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
  panel: {
    marginTop: 12,
    marginHorizontal: 20,
    padding: 6,
    borderRadius: 22,
    backgroundColor: PANEL_BG,
    borderWidth: 1,
    borderColor: PANEL_BORDER,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateButton: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  dateText: { fontSize: 15.5 },
  weekday: { fontSize: 12 },
  placeRow: { marginTop: 8, minHeight: 48, paddingHorizontal: 16, gap: 10 },
  placeText: { fontSize: 14 },
  table: {
    flex: 1,
    marginTop: 12,
    marginHorizontal: 20,
    padding: 10,
    borderRadius: 24,
    backgroundColor: PANEL_BG,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.28)',
  },
  row: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  head: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
    paddingBottom: 4,
  },
  headTitle: { fontSize: 14 },
  headTime: { fontSize: 11.5 },
  cell: {
    flex: 1,
    minWidth: 0,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  cellNow: {
    borderColor: colors.gold,
    boxShadow: '0 0 0 3px rgba(214,174,104,0.16)',
  },
  bar: { width: 3, alignSelf: 'stretch' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 14, flexShrink: 1 },
  nowTag: {
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: colors.gold,
  },
  nowText: { fontSize: 10, lineHeight: 15 },
  time: { fontSize: 12 },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingTop: 2,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11.5 },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
  retry: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  today: {
    marginTop: 12,
    marginHorizontal: 20,
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  todayText: { fontSize: 15.5 },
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
