import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/components/AppText';
import {
  checkKaalSarp,
  kaalSarpStatusKey,
  kaalSarpTone,
  type KaalSarpResult,
  type KaalSarpStatus,
} from '@/features/astrology/kaalSarp';
import { NorthIndianChart } from '@/features/astrology/NorthIndianChart';
import {
  currentChain,
  formatDegrees,
  wallDate,
  type ChartResult,
  type DashaPeriod,
  type Planet,
  type PlanetPosition,
  type Varga,
  type ZodiacSign,
  manglikStatus,
  manglikStatusKey,
} from '@/features/astrology/types';
import { Gradient, SerifText } from '@/features/home/ui';
import { formatMonthYear, formatShortDate } from '@/lib/dates';
import { useNow } from '@/lib/useNow';
import { colors, spacing, statusTones, touchTarget, type StatusTone } from '@/theme';

// ---------- Shared pieces ----------

/** Serif section heading with an optional line under it. */
export function SectionHead({
  title,
  sub,
  right,
}: {
  title: string;
  sub?: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.sectionHead}>
      <View style={styles.flex}>
        <SerifText size={22} accessibilityRole="header">
          {title}
        </SerifText>
        {sub !== undefined && (
          <AppText size={13.5} color="inkMuted">
            {sub}
          </AppText>
        )}
      </View>
      {right}
    </View>
  );
}

export function Tag({ tone, text }: { tone: StatusTone; text: string }) {
  const { bg, fg } = statusTones[tone];
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <AppText size={11.5} weight="bold" style={{ color: fg }} numberOfLines={1}>
        {text}
      </AppText>
    </View>
  );
}

/** Navy pill with gold text (retrograde, "Now"). */
function NavyPill({ text }: { text: string }) {
  return (
    <View style={styles.navyPill}>
      <AppText size={11.5} weight="bold" color="gold" numberOfLines={1}>
        {text}
      </AppText>
    </View>
  );
}

/** Navy strip that sends the user to book a consultation. */
export function ExpertCta({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.cta}>
      <View style={styles.flex}>
        <AppText size={12} weight="bold" color="gold" style={styles.overline}>
          {t('kundli.askTag')}
        </AppText>
        <AppText size={15} weight="bold" color="ivory">
          {message}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.navigate('/consult')}
        style={({ pressed }) => [styles.ctaButton, pressed && styles.pressed]}
      >
        <AppText size={14} weight="bold" color="ink">
          {t('kundli.book')}
        </AppText>
      </Pressable>
    </View>
  );
}

// ---------- Birth chart ----------

type ChartType = Varga | 'moon' | 'sun';
const CHART_TYPES: readonly ChartType[] = [
  'd1',
  'moon',
  'sun',
  'd2',
  'd3',
  'd7',
  'd9',
  'd10',
  'd12',
];

/** Lagna and placements of a chart type; Chandra and Surya charts are the D1 read from the Moon and Sun. */
function chartData(chart: ChartResult, type: ChartType) {
  if (type === 'moon' || type === 'sun') {
    const d1 = chart.vargas.find((v) => v.varga === 'd1');
    const from: ZodiacSign | undefined = chart.planets.find((p) => p.planet === type)?.sign;
    return d1 && from ? { lagna: from, planets: d1.planets } : undefined;
  }
  return chart.vargas.find((v) => v.varga === type);
}

function FactTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.factTile} accessible>
      <AppText size={12} color="inkMuted">
        {label}
      </AppText>
      <AppText size={16} weight="bold" numberOfLines={2}>
        {value}
      </AppText>
    </View>
  );
}

export function ChartsSection({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [type, setType] = useState<ChartType>('d1');
  const [picking, setPicking] = useState(false);
  const options = CHART_TYPES.filter((c) => chartData(chart, c)).map((c) => ({
    value: c,
    label: t(`kundli.chartTypes.${c}`),
  }));
  const data = chartData(chart, type);
  const title = t(`kundli.chartTypes.${type}`);
  const fromBody = type === 'moon' || type === 'sun';
  // Screen padding 20 + card padding 16 on each side.
  const size = Math.min(width - 72, 340);
  const retrograde = useMemo(
    () => new Set(chart.planets.filter((p) => p.isRetrograde).map((p) => p.planet)),
    [chart.planets],
  );
  const sun = chart.planets.find((p) => p.planet === 'sun');

  return (
    <View style={styles.section}>
      <SectionHead title={title} />
      <View style={styles.fieldBlock}>
        <AppText size={12.5} weight="bold" color="inkMuted">
          {t('kundli.chartType')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('kundli.chartType')}: ${title}`}
          accessibilityState={{ expanded: picking }}
          onPress={() => setPicking((open) => !open)}
          style={({ pressed }) => [
            styles.select,
            picking && styles.selectOpen,
            pressed && styles.pressed,
          ]}
        >
          <AppText size={15} weight="bold" style={styles.flex} numberOfLines={1}>
            {title}
          </AppText>
          <Ionicons
            name={picking ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={colors.goldDeep}
          />
        </Pressable>
        {picking && (
          // Drops over the chart below; picking an option (or the field again) closes it.
          <View style={styles.menu} accessibilityRole="radiogroup">
            {options.map((option, i) => {
              const selected = option.value === type;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    setType(option.value);
                    setPicking(false);
                  }}
                  style={({ pressed }) => [
                    styles.menuItem,
                    i > 0 && styles.menuDivider,
                    selected && styles.menuItemSelected,
                    pressed && styles.menuItemPressed,
                  ]}
                >
                  <AppText
                    size={15}
                    weight={selected ? 'bold' : 'regular'}
                    style={styles.flex}
                    numberOfLines={1}
                  >
                    {option.label}
                  </AppText>
                  {selected && <Ionicons name="checkmark" size={18} color={colors.goldDeep} />}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <View style={styles.chartCard}>
        <Gradient colors={['#FFFDF8', '#FBF6EA', '#F5EEDD']} angle={160} />
        {data && (
          <NorthIndianChart
            lagna={data.lagna}
            placements={data.planets}
            retrograde={retrograde}
            label={t('kundli.chartLabel', { varga: title })}
            size={size}
            markAscendant={!fromBody}
          />
        )}
        <View style={styles.legend}>
          {!fromBody && (
            <AppText size={12} color="inkMuted">
              <AppText size={12} weight="bold" color="saffron">
                {t('astro.ascendantShort')}
              </AppText>
              {` = ${t('kundli.ascendant')}`}
            </AppText>
          )}
          <AppText size={12} color="inkMuted">
            <AppText size={12} weight="bold" color="goldText">
              1–12
            </AppText>
            {` = ${t('kundli.signNumber')}`}
          </AppText>
        </View>
        <AppText size={12} color="inkMuted" align="center">
          {t('kundli.retrogradeNote')}
        </AppText>
      </View>

      <View style={styles.factGrid}>
        <FactTile
          label={t('kundli.lagna')}
          value={`${t(`astro.sign.${chart.lagna.sign}`)} ${formatDegrees(chart.lagna.degreeInSign)}`}
        />
        <FactTile label={t('kundli.moonSign')} value={t(`astro.sign.${chart.moonSign}`)} />
        <FactTile
          label={t('kundli.nakshatra')}
          value={t('kundli.padaValue', {
            nakshatra: t(`astro.nakshatra.${chart.moonNakshatra}`),
            pada: chart.moonPada,
          })}
        />
        {sun && <FactTile label={t('kundli.sunSign')} value={t(`astro.sign.${sun.sign}`)} />}
      </View>
      <ExpertCta message={t('kundli.askChart')} />
    </View>
  );
}

// ---------- Planets ----------

const PLANET_COLORS: Record<Planet, string> = {
  sun: '#E0812B',
  moon: '#7F8FB0',
  mars: '#B63E35',
  mercury: '#2E8B6E',
  jupiter: '#C29545',
  venus: '#C2577A',
  saturn: '#3E4A7A',
  rahu: '#4F4C6A',
  ketu: '#7A6352',
};

const isNode = (planet: Planet) => planet === 'rahu' || planet === 'ketu';

/** The status tag of a planet: its dignity, or "shadow planet" for Rahu and Ketu. */
function planetTag(p: PlanetPosition, t: TFunction): { tone: StatusTone; text: string } | null {
  if (isNode(p.planet)) return { tone: 'shadow', text: t('kundli.shadowPlanet') };
  const text = t(`astro.dignity.${p.dignity}`);
  switch (p.dignity) {
    case 'exalted':
      return { tone: 'exalted', text };
    case 'moolatrikona':
    case 'own':
      return { tone: 'own', text };
    case 'friend':
      return { tone: 'friendly', text };
    case 'enemy':
    case 'debilitated':
      return { tone: 'enemy', text };
    case 'neutral':
      return null;
  }
}

export function PlanetsSection({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <SectionHead title={t('kundli.planetsTitle')} sub={t('kundli.planetsSub')} />
      <View style={styles.stack}>
        {chart.planets.map((p) => (
          <PlanetCard key={p.planet} planet={p} />
        ))}
      </View>
      <ExpertCta message={t('kundli.askPlanets')} />
    </View>
  );
}

function PlanetCard({ planet: p }: { planet: PlanetPosition }) {
  const { t } = useTranslation();
  const tag = planetTag(p, t);
  return (
    <View style={styles.planetCard} accessible>
      <View style={[styles.planetBall, { backgroundColor: PLANET_COLORS[p.planet] }]}>
        <SerifText size={17} style={styles.white}>
          {t(`astro.planetShort.${p.planet}`)}
        </SerifText>
      </View>
      <View style={styles.flex}>
        <View style={styles.planetTitle}>
          <AppText size={16} weight="bold">
            {t(`astro.planet.${p.planet}`)}
          </AppText>
          {tag && <Tag tone={tag.tone} text={tag.text} />}
          {p.isRetrograde && !isNode(p.planet) && <NavyPill text={t('kundli.retrograde')} />}
          {p.isCombust && <Tag tone="shadow" text={t('kundli.combust')} />}
        </View>
        <AppText size={12.5} color="inkMuted">
          {`${t('kundli.nakshatraLine', {
            value: t('kundli.padaValue', {
              nakshatra: t(`astro.nakshatra.${p.nakshatra}`),
              pada: p.pada,
            }),
          })} · ${t('kundli.lordOf', { lord: t(`astro.planet.${p.nakshatraLord}`) })}`}
        </AppText>
      </View>
      <View style={styles.planetRight}>
        <AppText size={15} weight="bold" align="right">
          {t(`astro.sign.${p.sign}`)}
        </AppText>
        <AppText size={12.5} color="inkMuted" align="right">
          {t('kundli.houseDegree', { house: p.house, degree: formatDegrees(p.degreeInSign) })}
        </AppText>
      </View>
    </View>
  );
}

// ---------- Dasha ----------

const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_MS = 365.2425 * DAY_MS;
const MONTH_MS = YEAR_MS / 12;

/** Share of a period already over at `now`, 0–1. */
function progress(period: DashaPeriod, now: number): number {
  const start = Date.parse(period.start);
  const end = Date.parse(period.end);
  return end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : 0;
}

/** "2016–18": years a period spans. */
function yearSpan(period: DashaPeriod): string {
  const from = period.start.slice(0, 4);
  const to = period.end.slice(0, 4);
  if (from === to) return from;
  return from.slice(0, 2) === to.slice(0, 2) ? `${from}–${to.slice(2)}` : `${from}–${to}`;
}

/** The period after `current` at the same level: its next sibling, else the first child of the parent's next sibling. */
function nextPeriod(
  siblings: DashaPeriod[],
  current: DashaPeriod,
  parentSiblings: DashaPeriod[],
  parent: DashaPeriod,
): DashaPeriod | undefined {
  const next = siblings[siblings.indexOf(current) + 1];
  if (next) return next;
  return parentSiblings[parentSiblings.indexOf(parent) + 1]?.subPeriods[0];
}

export function DashaSection({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  const now = useNow();
  const chain = useMemo(() => currentChain(chart.dasha, new Date(now)), [chart.dasha, now]);
  const [maha] = chain;
  return (
    <View style={styles.section}>
      <SectionHead
        title={t('kundli.dashaTitle')}
        sub={t('kundli.dashaSub', { nakshatra: t(`astro.nakshatra.${chart.moonNakshatra}`) })}
      />
      {maha && <CurrentDasha chart={chart} chain={chain} now={now} />}
      {maha && maha.subPeriods.length > 0 && (
        <View style={styles.block}>
          <SectionHead title={t('kundli.antarHead', { lord: t(`astro.planet.${maha.lord}`) })} />
          <View style={styles.antarGrid}>
            {maha.subPeriods.map((sub) => {
              const current = chain[1] === sub;
              const past = !current && Date.parse(sub.end) <= now;
              return (
                <View
                  key={sub.start}
                  accessible
                  style={[styles.antarCell, past && styles.antarPast, current && styles.antarNow]}
                >
                  <AppText
                    size={14.5}
                    weight="bold"
                    align="center"
                    color={current ? 'ivory' : past ? 'textPast' : 'ink'}
                  >
                    {t(`astro.planet.${sub.lord}`)}
                  </AppText>
                  <AppText
                    size={11.5}
                    align="center"
                    color={current ? 'lavender' : past ? 'textPast' : 'inkMuted'}
                  >
                    {yearSpan(sub)}
                  </AppText>
                </View>
              );
            })}
          </View>
        </View>
      )}
      <View style={styles.block}>
        <SectionHead title={t('kundli.timeline')} />
        <View style={styles.listCard}>
          {chart.dasha.map((period, i) => (
            <TimelineRow
              key={period.start}
              period={period}
              running={chain}
              now={now}
              last={i === chart.dasha.length - 1}
            />
          ))}
        </View>
      </View>
      <ExpertCta message={t('kundli.askDasha')} />
    </View>
  );
}

function CurrentDasha({
  chart,
  chain,
  now,
}: {
  chart: ChartResult;
  chain: DashaPeriod[];
  now: number;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const [maha, antar, pratyantar] = chain;
  if (!maha) return null;
  const lord = t(`astro.planet.${maha.lord}`);
  const done = progress(maha, now);
  const monthsLeft = Math.max(0, Math.floor((Date.parse(maha.end) - now) / MONTH_MS));
  const years = Math.round((Date.parse(maha.end) - Date.parse(maha.start)) / YEAR_MS);
  const month = (iso: string) => formatMonthYear(wallDate(iso), language);
  const next = antar && nextPeriod(maha.subPeriods, antar, chart.dasha, maha);
  const nextMaha = next && chart.dasha.find((m) => m.subPeriods.includes(next));
  const pair = (a: DashaPeriod, b: DashaPeriod) =>
    t('kundli.pairName', {
      maha: t(`astro.planet.${a.lord}`),
      antar: t(`astro.planet.${b.lord}`),
    });

  return (
    <View style={styles.hero}>
      <Gradient colors={[colors.indigo, colors.navy]} angle={160} />
      <View style={styles.heroHead}>
        <View style={styles.heroBall}>
          <SerifText size={21} style={styles.white}>
            {t(`astro.planetShort.${maha.lord}`)}
          </SerifText>
        </View>
        <View style={styles.flex}>
          <AppText size={12} weight="bold" color="gold" style={styles.overline}>
            {t('kundli.currentMaha')}
          </AppText>
          <SerifText size={24} color="ivory">
            {t('kundli.mahadasha', { lord })}
          </SerifText>
          <AppText size={13} color="lavender">
            {t('kundli.mahaSpan', { from: month(maha.start), to: month(maha.end), years })}
          </AppText>
        </View>
      </View>
      <ProgressBar value={done} height={8} />
      <View style={styles.progressText}>
        <AppText size={12} color="lavender">
          {t('kundli.percentDone', { percent: Math.round(done * 100) })}
        </AppText>
        <AppText size={12} color="lavender">
          {monthsLeft < 12
            ? t('kundli.leftMonths', { months: monthsLeft })
            : monthsLeft % 12 === 0
              ? t('kundli.leftYears', { years: monthsLeft / 12 })
              : t('kundli.leftYearsMonths', {
                  years: Math.floor(monthsLeft / 12),
                  months: monthsLeft % 12,
                })}
        </AppText>
      </View>
      {antar && (
        <View style={styles.antarBox}>
          <View style={styles.antarHead}>
            <View style={styles.flex}>
              <AppText size={12} color="lavender">
                {t('kundli.currentAntar')}
              </AppText>
              <AppText size={17} weight="bold" color="ivory">
                {pair(maha, antar)}
              </AppText>
            </View>
            <AppText size={12.5} color="lavender" align="right">
              {`${month(antar.start)} –\n${month(antar.end)}`}
            </AppText>
          </View>
          <ProgressBar value={progress(antar, now)} height={6} solid />
          {pratyantar && (
            <AppText size={12.5} color="lavender">
              {t('kundli.currentPratyantar', {
                lord: t(`astro.planet.${pratyantar.lord}`),
                date: formatShortDate(wallDate(pratyantar.end), language),
              })}
            </AppText>
          )}
          {next && nextMaha && (
            <AppText size={12.5} color="goldSoftText">
              {t('kundli.nextAntar', { name: pair(nextMaha, next), date: month(next.start) })}
            </AppText>
          )}
        </View>
      )}
    </View>
  );
}

function ProgressBar({ value, height, solid }: { value: number; height: number; solid?: boolean }) {
  return (
    <View style={[styles.track, { height, borderRadius: height / 2 }]}>
      <View
        style={[
          styles.fill,
          { width: `${Math.round(value * 100)}%`, borderRadius: height / 2 },
          solid && styles.fillSolid,
        ]}
      >
        {!solid && <Gradient colors={[colors.gold, colors.saffronBright]} angle={90} />}
      </View>
    </View>
  );
}

/** A mahadasha on the timeline; opens to its sub-periods (and those to theirs). */
function TimelineRow({
  period,
  running,
  last,
  now,
}: {
  period: DashaPeriod;
  running: readonly DashaPeriod[];
  last: boolean;
  now: number;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const isNow = running.includes(period);
  const past = !isNow && Date.parse(period.end) <= now;
  const lord = t(`astro.planet.${period.lord}`);
  const expandable = period.subPeriods.length > 0;
  const span = `${period.start.slice(0, 4)} – ${period.end.slice(0, 4)}`;
  return (
    <View style={!last && styles.divider}>
      <Pressable
        accessibilityRole={expandable ? 'button' : 'text'}
        accessibilityState={expandable ? { expanded: open } : undefined}
        accessibilityHint={expandable ? t('kundli.showSub', { lord }) : undefined}
        disabled={!expandable}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [styles.timelineRow, pressed && styles.pressed]}
      >
        <View
          style={[styles.dot, isNow ? styles.dotNow : past ? styles.dotPast : styles.dotNext]}
        />
        <AppText
          size={15}
          weight={isNow ? 'bold' : 'medium'}
          color={past ? 'textPast' : 'ink'}
          style={styles.flex}
        >
          {lord}
        </AppText>
        {isNow && <NavyPill text={t('kundli.now')} />}
        <AppText size={13} color={past ? 'textPast' : 'slate'} style={styles.timelineSpan}>
          {span}
        </AppText>
        {expandable && (
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={colors.textMuted}
          />
        )}
      </Pressable>
      {open && (
        <View style={styles.subList}>
          {period.subPeriods.map((sub) => (
            <SubPeriodRow key={sub.start} period={sub} running={running} depth={0} />
          ))}
        </View>
      )}
    </View>
  );
}

function SubPeriodRow({
  period,
  running,
  depth,
}: {
  period: DashaPeriod;
  running: readonly DashaPeriod[];
  depth: number;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const isNow = running.includes(period);
  const lord = t(`astro.planet.${period.lord}`);
  const expandable = period.subPeriods.length > 0;
  const range = t('kundli.periodRange', {
    from: formatShortDate(wallDate(period.start), i18n.language),
    to: formatShortDate(wallDate(period.end), i18n.language),
  });
  return (
    <View>
      <Pressable
        accessibilityRole={expandable ? 'button' : 'text'}
        accessibilityState={expandable ? { expanded: open } : undefined}
        accessibilityHint={expandable ? t('kundli.showSub', { lord }) : undefined}
        disabled={!expandable}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [
          styles.subRow,
          { paddingLeft: 26 + depth * 16 },
          isNow && styles.subRowNow,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.flex}>
          <AppText size={14} weight={isNow ? 'bold' : 'medium'}>
            {lord}
          </AppText>
          <AppText size={12} color="inkMuted">
            {range}
          </AppText>
        </View>
        {isNow && <NavyPill text={t('kundli.now')} />}
        {expandable && (
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={16}
            color={colors.textMuted}
          />
        )}
      </Pressable>
      {open &&
        period.subPeriods.map((sub) => (
          <SubPeriodRow key={sub.start} period={sub} running={running} depth={depth + 1} />
        ))}
    </View>
  );
}

// ---------- Dosha (Manglik, Kaal Sarp) ----------

type IconName = ComponentProps<typeof Ionicons>['name'];

type Factor = 'dosha' | 'anshik' | 'none';

const factorTone: Record<Factor, StatusTone> = { dosha: 'enemy', anshik: 'own', none: 'exalted' };
const factorTag = {
  dosha: 'kundli.dosha',
  anshik: 'kundli.anshikDosha',
  none: 'kundli.noDosha',
} as const;

function FactorRow({ label, value, factor }: { label: string; value: string; factor: Factor }) {
  const { t } = useTranslation();
  const tone = factorTone[factor];
  const icon: IconName = factor === 'none' ? 'checkmark' : 'alert';
  return (
    <View style={styles.factorCard} accessible>
      <View style={[styles.factorIcon, { backgroundColor: statusTones[tone].bg }]}>
        <Ionicons name={icon} size={18} color={statusTones[tone].fg} />
      </View>
      <View style={styles.flex}>
        <AppText size={15} weight="bold">
          {label}
        </AppText>
        <AppText size={12.5} color="inkMuted">
          {value}
        </AppText>
      </View>
      <Tag tone={tone} text={t(factorTag[factor])} />
    </View>
  );
}

/** Dosha tab: Manglik, then Kaal Sarp, then one consult button. */
export function DoshaSection({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  const kaalSarp = useMemo(() => {
    try {
      return checkKaalSarp(chart);
    } catch {
      // A chart without Rahu or one of the seven planets; leave the card out.
      return null;
    }
  }, [chart]);
  const anyDosha =
    manglikStatus(chart.manglik) !== 'none' || (kaalSarp?.status ?? 'none') !== 'none';
  return (
    <View style={styles.section}>
      <ManglikAnalysis chart={chart} />
      {kaalSarp && <KaalSarpAnalysis chart={chart} result={kaalSarp} />}
      <Pressable
        accessibilityRole="button"
        onPress={() => router.navigate('/consult')}
        style={({ pressed }) => [styles.goldButton, styles.doshaButton, pressed && styles.pressed]}
      >
        <AppText size={14} weight="bold" color="ink" align="center" style={styles.stretch}>
          {t('kundli.talk')}
        </AppText>
      </Pressable>
      {anyDosha && (
        <AppText size={12} color="textPast" align="center">
          {t('kundli.manglikAsk')}
        </AppText>
      )}
    </View>
  );
}

/** Navy result card shared by the Manglik and Kaal Sarp analyses. */
export function ResultHero({ title, children }: { title: string; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <View style={[styles.hero, styles.heroCentered]}>
      <Gradient colors={[colors.indigo, colors.navy]} angle={160} />
      <AppText size={12} weight="bold" color="gold" style={styles.overline}>
        {t('kundli.result')}
      </AppText>
      <SerifText size={26} color="ivory" style={[styles.centered, styles.stretch]}>
        {title}
      </SerifText>
      {children}
    </View>
  );
}

function ManglikAnalysis({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  const m = chart.manglik;
  const status = manglikStatus(m);
  return (
    <View style={styles.section}>
      <SectionHead title={t('kundli.manglikTitle')} sub={t('kundli.manglikSub')} />
      <ResultHero title={t(manglikStatusKey[status])}>
        {m.providerScore !== null && (
          <AppText size={13.5} color="lavender" align="center">
            {t('kundli.providerScore', { score: Math.round(m.providerScore) })}
          </AppText>
        )}
      </ResultHero>

      <View style={styles.block}>
        <SectionHead title={t('kundli.whyHead')} />
        <View style={styles.stack}>
          <FactorRow
            label={t('kundli.fromLagna')}
            value={t('kundli.marsFromLagna', { house: m.marsHouseFromLagna })}
            factor={m.fromLagna ? 'dosha' : 'none'}
          />
          <FactorRow
            label={t('kundli.fromMoon')}
            value={t('kundli.marsFromMoon', { house: m.marsHouseFromMoon })}
            factor={!m.fromMoon ? 'none' : m.fromLagna ? 'dosha' : 'anshik'}
          />
        </View>
        <AppText size={12.5} color="inkMuted">
          {t('kundli.manglikRule')}
        </AppText>
      </View>
    </View>
  );
}

const kaalSarpFactor: Record<KaalSarpStatus, Factor> = {
  full: 'dosha',
  partial: 'anshik',
  none: 'none',
};

function KaalSarpAnalysis({ chart, result }: { chart: ChartResult; result: KaalSarpResult }) {
  const { t } = useTranslation();
  const present = result.status !== 'none';
  const find = (planet: Planet) => chart.planets.find((p) => p.planet === planet);
  const rahu = find('rahu');
  const ketu = find('ketu');
  const placement = (p: PlanetPosition | undefined) =>
    p ? `${t(`astro.sign.${p.sign}`)} ${formatDegrees(p.degreeInSign)}` : '';

  return (
    <View style={[styles.section, styles.doshaGap]}>
      <SectionHead title={t('kaalSarp.analysisTitle')} sub={t('kaalSarp.analysisSub')} />
      <ResultHero title={t(kaalSarpStatusKey[result.status])}>
        {present && result.type && (
          <View style={styles.heroTags}>
            <Tag tone={kaalSarpTone[result.status]} text={t(result.type)} />
            {result.direction && (
              <Tag tone="own" text={t(`kaalSarp.direction.${result.direction}`)} />
            )}
          </View>
        )}
        <AppText size={13.5} color="lavender" align="center">
          {t('kaalSarp.nodeHouses', { rahu: result.rahuHouse, ketu: result.ketuHouse })}
        </AppText>
      </ResultHero>

      <View style={styles.block}>
        <SectionHead title={t('kundli.whyHead')} />
        <View style={styles.stack}>
          <FactorRow
            label={t('astro.planet.rahu')}
            value={t('kaalSarp.nodeAt', {
              place: placement(rahu),
              house: result.rahuHouse,
            })}
            factor={kaalSarpFactor[result.status]}
          />
          <FactorRow
            label={t('astro.planet.ketu')}
            value={t('kaalSarp.nodeAt', {
              place: placement(ketu),
              house: result.ketuHouse,
            })}
            factor={kaalSarpFactor[result.status]}
          />
        </View>
        <View style={styles.reasonCard}>
          {result.reasons.map((key) => (
            <View key={key} style={styles.reasonRow}>
              <View style={styles.reasonDot} />
              <AppText size={13.5} style={styles.flex}>
                {t(key)}
              </AppText>
            </View>
          ))}
        </View>
        <AppText size={12.5} color="inkMuted">
          {t('kaalSarp.rule')}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  white: { color: '#FFFFFF' },
  centered: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
  pressed: { opacity: 0.75 },
  overline: { letterSpacing: 1, textTransform: 'uppercase' },
  section: { gap: 14 },
  block: { gap: 12, marginTop: 10 },
  stack: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // One line and no shrinking: Android can measure Devanagari too narrow, wrap it and clip the rest.
  tag: {
    flexShrink: 0,
    minHeight: 20,
    paddingHorizontal: 8,
    borderRadius: 10,
    justifyContent: 'center',
  },
  navyPill: {
    flexShrink: 0,
    minHeight: 20,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: colors.navy,
    justifyContent: 'center',
  },
  cta: {
    marginTop: 2,
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: colors.navy,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ctaButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Above the chart card so the open menu draws over it.
  fieldBlock: { gap: 6, zIndex: 10, elevation: 10 },
  selectOpen: { borderColor: colors.gold },
  menu: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 6,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2DACA',
    backgroundColor: colors.surface,
    boxShadow: '0 12px 28px rgba(16,21,43,0.16)',
  },
  menuItem: {
    minHeight: 44,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  menuDivider: { borderTopWidth: 1, borderTopColor: colors.rowDivider },
  menuItemSelected: { backgroundColor: colors.rowStripe },
  menuItemPressed: { backgroundColor: colors.goldWash },
  select: {
    height: 48,
    paddingLeft: 16,
    paddingRight: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2DACA',
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    boxShadow: '0 4px 12px rgba(16,21,43,0.05)',
  },
  chartCard: {
    borderRadius: 24,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E8DCC2',
    overflow: 'hidden',
    alignItems: 'center',
    boxShadow: '0 10px 26px rgba(16,21,43,0.07)',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14 },
  factGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  factTile: {
    flexBasis: '46%',
    flexGrow: 1,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },

  planetCard: {
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  planetBall: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: 'inset 0 -6px 12px rgba(0,0,0,0.18)',
  },
  planetTitle: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  planetRight: { flexShrink: 0, maxWidth: '38%' },

  hero: {
    borderRadius: 24,
    padding: 18,
    gap: 10,
    overflow: 'hidden',
    boxShadow: '0 14px 30px rgba(16,21,43,0.18)',
  },
  heroCentered: { alignItems: 'center', gap: 2 },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 4 },
  heroBall: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.slate,
    borderWidth: 2,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { backgroundColor: 'rgba(248,246,240,0.14)', overflow: 'hidden' },
  fill: { height: '100%', overflow: 'hidden' },
  fillSolid: { backgroundColor: colors.gold },
  progressText: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  antarBox: {
    marginTop: 4,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
    backgroundColor: 'rgba(248,246,240,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(248,246,240,0.12)',
  },
  antarHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  antarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  antarCell: {
    flexBasis: '30%',
    flexGrow: 1,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  antarPast: { backgroundColor: '#EFEBE1' },
  antarNow: { backgroundColor: colors.navy, borderColor: colors.gold, borderWidth: 1.5 },
  listCard: {
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.rowDivider },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: touchTarget,
    paddingVertical: 6,
  },
  timelineSpan: { minWidth: 92, textAlign: 'right' },
  dot: { width: 14, height: 14, borderRadius: 7 },
  dotNow: { backgroundColor: colors.gold, borderWidth: 3, borderColor: '#F2E2C6' },
  dotPast: { backgroundColor: '#C9C4D6' },
  dotNext: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.violet },
  subList: { paddingBottom: spacing.sm },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: touchTarget,
    paddingVertical: 6,
    paddingRight: 4,
    borderRadius: 12,
  },
  subRowNow: { backgroundColor: colors.goldWash },

  factorCard: {
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  factorIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doshaButton: { marginTop: 10 },
  doshaGap: { marginTop: 18 },
  heroTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
    marginBottom: 4,
  },
  reasonCard: {
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  reasonRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  reasonDot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: colors.gold },
  goldButton: {
    minHeight: 48,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
