import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { NavyTabs } from '@/components/NavyTabs';
import { Screen } from '@/components/Screen';
import { ErrorState } from '@/components/StateViews';
import { useHoroscopes } from '@/features/astrology/api';
import { HoroscopeBody } from '@/features/astrology/HoroscopeBody';
import {
  HOROSCOPE_PERIODS,
  ZODIAC_SIGNS,
  horoscopeFor,
  type HoroscopePeriod,
  type ZodiacSign,
} from '@/features/astrology/types';
import { useMoonSign } from '@/features/astrology/useMoonSign';
import { SignChip } from '@/features/home/HoroscopeSection';
import { SerifText } from '@/features/home/ui';
import { ZodiacGlyph } from '@/features/home/ZodiacGlyph';
import { formatMonthLong, formatWeekdayDate, todayIst } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme';

const isSign = (v: unknown): v is ZodiacSign =>
  typeof v === 'string' && (ZODIAC_SIGNS as readonly string[]).includes(v);

const isPeriod = (v: unknown): v is HoroscopePeriod =>
  typeof v === 'string' && (HOROSCOPE_PERIODS as readonly string[]).includes(v);

const TAB_LABEL = {
  daily: 'horoscope.tabDaily',
  monthly: 'horoscope.tabMonthly',
  yearly: 'horoscope.tabYearly',
} as const;

const EYEBROW = {
  daily: 'horoscope.eyebrowDaily',
  monthly: 'horoscope.eyebrowMonthly',
  yearly: 'horoscope.eyebrowYearly',
} as const;

const NOT_PUBLISHED = {
  daily: 'horoscope.notPublished',
  monthly: 'horoscope.notPublishedMonthly',
  yearly: 'horoscope.notPublishedYearly',
} as const;

/** Width of a sign chip plus the gap after it, to scroll the chosen sign into view. */
const CHIP_STEP = 62;

/** "Monday, 8 December 2026", "December 2026" or "2026". */
function periodLabel(period: HoroscopePeriod, date: string, language: string): string {
  if (period === 'monthly') return formatMonthLong(date, language);
  if (period === 'yearly') return date.slice(0, 4);
  return formatWeekdayDate(date, language);
}

export default function HoroscopeScreen() {
  const { t, i18n } = useTranslation();
  const params = useLocalSearchParams<{ sign?: string; period?: string }>();
  const moonSign = useMoonSign();
  const [chosen, setChosen] = useState<ZodiacSign | undefined>(
    isSign(params.sign) ? params.sign : undefined,
  );
  const [period, setPeriod] = useState<HoroscopePeriod>(
    isPeriod(params.period) ? params.period : 'daily',
  );
  const sign = chosen ?? moonSign ?? 'aries';
  const date = todayIst();
  const query = useHoroscopes(period, date);
  const entry = query.data?.find((h) => h.sign === sign);
  const { text, content } =
    entry?.available === true
      ? horoscopeFor(entry, i18n.language === 'hi' ? 'hi' : 'en')
      : { text: null, content: null };
  const label = periodLabel(period, date, i18n.language);
  const signName = t(`astro.sign.${sign}`);

  // Scroll the chosen sign into view once, clamped so the last signs stay flush right.
  const chipRef = useRef<ScrollViewInstance>(null);
  const chipSizes = useRef({ view: 0, content: 0, done: false });
  const scrollChipsIntoView = () => {
    const m = chipSizes.current;
    if (m.done || m.view === 0 || m.content === 0) return;
    m.done = true;
    const want = ZODIAC_SIGNS.indexOf(sign) * CHIP_STEP - 2 * CHIP_STEP;
    const x = Math.min(Math.max(0, want), Math.max(0, m.content - m.view));
    chipRef.current?.scrollTo({ x, y: 0, animated: false });
  };

  return (
    <Screen
      // Re-mount on a language switch: Android keeps the old text measurements and clips labels.
      key={i18n.language}
      header={
        <NavyHeader title={t('horoscope.title')} subtitle={label}>
          <NavyTabs
            tabs={HOROSCOPE_PERIODS.map((p) => ({ value: p, label: t(TAB_LABEL[p]) }))}
            value={period}
            onChange={setPeriod}
            accessibilityLabel={t('horoscope.periodTabs')}
          />
        </NavyHeader>
      }
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      // The sign row stays in view while the horoscope scrolls.
      stickyHeaderIndices={[1]}
    >
      <SerifText size={20} accessibilityRole="header" style={styles.title}>
        {t('horoscope.chooseSign')}
      </SerifText>
      {/* Sticky: its top padding hides under the header's curve once stuck, so the chips stay visible. */}
      <View style={styles.sticky} collapsable={false}>
        <View style={styles.stickyBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipScroll}
            contentContainerStyle={styles.chips}
            ref={chipRef}
            onLayout={(e) => {
              chipSizes.current.view = e.nativeEvent.layout.width;
              scrollChipsIntoView();
            }}
            onContentSizeChange={(w) => {
              chipSizes.current.content = w;
              scrollChipsIntoView();
            }}
            accessibilityRole="tablist"
            accessibilityLabel={t('horoscope.chooseSign')}
          >
            {ZODIAC_SIGNS.map((s) => (
              <SignChip
                key={s}
                sign={s}
                selected={s === sign}
                mine={s === moonSign}
                onPress={() => setChosen(s)}
              />
            ))}
          </ScrollView>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <View style={styles.medallion}>
            <ZodiacGlyph sign={sign} size={28} color={colors.gold} />
          </View>
          <View style={styles.flex}>
            <AppText size={11.5} weight="bold" color="goldDeep" style={styles.eyebrow}>
              {t(EYEBROW[period])}
            </AppText>
            <SerifText size={22} numberOfLines={1} accessibilityRole="header">
              {signName}
            </SerifText>
            <AppText variant="caption" color="inkMuted" numberOfLines={1}>
              {label}
            </AppText>
          </View>
          {sign === moonSign && (
            <View style={styles.badge}>
              <AppText size={11} weight="bold" color="goldDeep" numberOfLines={1}>
                {t('horoscope.yourSign')}
              </AppText>
            </View>
          )}
        </View>

        <View style={styles.divider} />

        {query.data === undefined ? (
          query.isError ? (
            <ErrorState
              message={errorMessage(query.error, t)}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <ActivityIndicator color={colors.goldDeep} style={styles.loading} />
          )
        ) : content ? (
          <HoroscopeBody content={content} />
        ) : text ? (
          <SerifText size={16} style={styles.text}>
            {text}
          </SerifText>
        ) : (
          <AppText color="inkMuted">{t(NOT_PUBLISHED[period], { sign: signName })}</AppText>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // "Choose a sign" sits 4 dp above the chips; the negative margin cancels the page gap and the sticky
  // row's top padding (NAVY_HEADER_RADIUS), which is only there to clear the header's curve when stuck.
  title: { marginBottom: 4 - spacing.lg - NAVY_HEADER_RADIUS },
  sticky: { paddingTop: NAVY_HEADER_RADIUS },
  stickyBar: {
    backgroundColor: colors.background,
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  // Full-bleed sign row: the chips scroll edge to edge past the page margin.
  chipScroll: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  chips: { gap: 8, paddingHorizontal: spacing.lg, paddingTop: 8, paddingBottom: 6 },
  card: {
    borderRadius: 22,
    padding: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    boxShadow: '0 8px 20px rgba(16,21,43,0.06)',
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  medallion: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.night,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 0 0 4px rgba(214,174,104,0.14)',
  },
  eyebrow: { letterSpacing: 1, textTransform: 'uppercase' },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: colors.goldWash,
  },
  divider: { height: 1, backgroundColor: colors.hairline, marginVertical: 16 },
  loading: { paddingVertical: 24 },
  text: { lineHeight: 27 },
});
