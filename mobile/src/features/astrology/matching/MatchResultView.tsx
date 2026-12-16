import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { PinnedChipTabs, StickyChipTabs, useStickyTabs } from '@/components/ChipTabs';
import { NAVY_HEADER_RADIUS } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { MatchCharts } from '@/features/astrology/matching/MatchCharts';
import { MatchBirthDetails } from '@/features/astrology/BirthDetailsTable';
import { ExpertCta } from '@/features/astrology/KundliSections';
import { kootaValueLabel } from '@/features/astrology/labels';
import {
  InfoCard,
  Initial,
  Tag,
  kootaColor,
  verdictColor,
  verdictTone,
} from '@/features/astrology/matching/parts';
import { ScoreRing } from '@/features/astrology/ScoreRing';
import {
  manglikStatus,
  manglikStatusKey,
  type KootaScore,
  type ManglikStatus,
  type MatchReport,
  type MatchResult,
} from '@/features/astrology/types';
import { Gradient, SerifText } from '@/features/home/ui';
import { formatShortDate } from '@/lib/dates';
import { colors, type StatusTone } from '@/theme';

/**
 * The match result screen: hero, tab chips (which stick under the header while the page scrolls),
 * then the chosen page. Renders the Screen itself so the chips can be one of its direct children.
 */
export function MatchResultView({ report, header }: { report: MatchReport; header: ReactNode }) {
  const { t } = useTranslation();
  const { result } = report;
  const [index, setIndex] = useState(0);
  const page = useRef<ScrollViewInstance>(null);
  const sticky = useStickyTabs(page);

  const pages: PagerPage[] = [
    {
      key: 'kootas',
      label: t('matching.kootaTable'),
      content: (
        <View style={styles.stack}>
          <KootaList result={result} />
          <DoshaCard result={result} />
          <ManglikCard result={result} />
        </View>
      ),
    },
    // Matches cached on the device before birth details were part of the report lack them.
    ...(report.boy && report.girl
      ? [
          {
            key: 'chart',
            label: t('matching.chart'),
            content: <MatchCharts boy={report.boy} girl={report.girl} />,
          },
          {
            key: 'birth',
            label: t('matching.birthDetails'),
            content: <MatchBirthDetails boy={report.boy} girl={report.girl} result={result} />,
          },
        ]
      : []),
  ];
  const tabbed = pages.length > 1;
  const current = pages[index] ?? pages[0]!;
  const change = (next: number) => {
    setIndex(next);
    sticky.settle();
  };
  const chips = pages.map((p) => ({ value: p.key, label: p.label }));
  const pick = (key: string) => change(pages.findIndex((p) => p.key === key));

  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      scrollRef={page}
      onScroll={sticky.onScroll}
      onScrollLayout={sticky.onViewport}
      overlay={
        tabbed ? (
          <PinnedChipTabs
            sticky={sticky}
            inset={16}
            fill
            tabs={chips}
            value={current.key}
            onChange={pick}
          />
        ) : null
      }
    >
      <MatchHero report={report} />
      {tabbed && (
        <StickyChipTabs
          sticky={sticky}
          inset={16}
          fill
          tabs={chips}
          value={current.key}
          onChange={pick}
        />
      )}
      <MatchPages pages={pages} index={index} onChange={change} minHeight={sticky.minHeight} />
      <ExpertCta message={t('matching.consult')} />
    </Screen>
  );
}

// ---------- Hero ----------

function MatchHero({ report }: { report: MatchReport }) {
  const { t, i18n } = useTranslation();
  const { result } = report;
  const score = t('matching.score', { total: result.total, max: result.max });
  const verdict = t(`matching.verdict.${result.verdict}`);
  const names = t('matching.listItem', { boy: result.boy.name, girl: result.girl.name });

  return (
    <View style={styles.hero}>
      <Gradient colors={[colors.indigo, colors.navy]} angle={160} />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={260} height={200} viewBox="0 0 260 200" style={styles.heroRings}>
          <G fill="none" stroke={colors.gold} strokeOpacity={0.12}>
            <Circle cx={220} cy={40} r={56} />
            <Circle cx={220} cy={40} r={88} strokeDasharray="2 6" />
          </G>
          <G fill={colors.ivory} fillOpacity={0.5}>
            <Circle cx={40} cy={30} r={1.2} />
            <Circle cx={140} cy={14} r={1} />
          </G>
        </Svg>
      </View>

      <View style={styles.couple} accessible accessibilityLabel={names}>
        <Person name={result.boy.name} role={t('matching.boy')} />
        <View style={styles.joiner}>
          <View style={styles.joinLine} />
          <View style={styles.heartBadge}>
            <Ionicons name="heart" size={16} color={colors.navy} />
          </View>
          <View style={styles.joinLine} />
        </View>
        <Person name={result.girl.name} role={t('matching.girl')} />
      </View>

      <ScoreRing
        total={result.total}
        max={result.max}
        label={`${score}, ${verdict}`}
        size={168}
        stroke={12}
        color={verdictColor(result.verdict, true)}
        trackColor="rgba(248,246,240,0.12)"
      >
        <SerifText size={42} color="ivory">
          {String(result.total)}
        </SerifText>
        <AppText size={12.5} color="lavender">
          {t('matching.gunas')}
        </AppText>
      </ScoreRing>

      <View style={styles.heroFoot}>
        <Tag tone={verdictTone[result.verdict]} text={verdict} center />
        <AppText size={15} weight="medium" color="ivory" align="center">
          {score}
        </AppText>
        <AppText size={12.5} color="lavender" align="center">
          {t('matching.matchedOn', {
            date: formatShortDate(report.createdAt.slice(0, 10), i18n.language),
          })}
        </AppText>
      </View>
    </View>
  );
}

function Person({ name, role }: { name: string; role: string }) {
  return (
    <View style={styles.person}>
      <Initial name={name} size={50} />
      <AppText size={15} weight="bold" color="ivory" align="center" numberOfLines={1}>
        {name}
      </AppText>
      <AppText size={12} color="goldSoftText" align="center" numberOfLines={1}>
        {role}
      </AppText>
    </View>
  );
}

// ---------- Ashtakoota ----------

function KootaList({ result }: { result: MatchResult }) {
  const { t } = useTranslation();
  return (
    <View style={styles.stack}>
      <View>
        <SerifText size={22} accessibilityRole="header">
          {t('matching.breakdown')}
        </SerifText>
        <AppText size={13.5} color="inkMuted">
          {t('matching.breakdownSub', { count: result.kootas.length, max: result.max })}
        </AppText>
      </View>
      <View style={styles.table}>
        {result.kootas.map((k, i) => (
          <KootaRow key={k.koota} koota={k} index={i + 1} last={i === result.kootas.length - 1} />
        ))}
      </View>
    </View>
  );
}

function KootaRow({ koota: k, index, last }: { koota: KootaScore; index: number; last: boolean }) {
  const { t } = useTranslation();
  const tone = kootaColor(k.obtained, k.max);
  const share = k.max > 0 ? Math.max(0, Math.min(1, k.obtained / k.max)) : 0;
  const name = t(`astro.koota.${k.koota}`);
  const points = t('matching.pointsValue', { obtained: k.obtained, max: k.max });
  return (
    <View
      style={[styles.kootaRow, !last && styles.rowDivider, index % 2 === 0 && styles.rowStripe]}
      accessible
      accessibilityLabel={`${name}, ${points}`}
    >
      <View style={styles.kootaHead}>
        <View style={styles.index}>
          <AppText size={13} weight="bold" color="gold">
            {String(index)}
          </AppText>
        </View>
        <View style={styles.flex}>
          <AppText size={16} weight="bold" numberOfLines={1}>
            {name}
          </AppText>
          <AppText size={13} color="inkMuted">
            {t(`astro.kootaMeaning.${k.koota}`)}
          </AppText>
        </View>
        <AppText size={16} weight="bold" style={{ color: tone }}>
          {points}
        </AppText>
      </View>

      <View style={styles.bar}>
        <View
          style={[styles.barFill, { width: `${String(share * 100)}%`, backgroundColor: tone }]}
        />
      </View>

      <View style={styles.attrs}>
        <Attr who={t('matching.boy')} value={kootaValueLabel(t, k.koota, k.boyValue)} />
        <Attr who={t('matching.girl')} value={kootaValueLabel(t, k.koota, k.girlValue)} />
      </View>
    </View>
  );
}

function Attr({ who, value }: { who: string; value: string }) {
  return (
    <View style={styles.attr}>
      <AppText size={12} color="inkMuted">
        {who}
      </AppText>
      <AppText size={13} weight="medium" style={styles.attrValue}>
        {value}
      </AppText>
    </View>
  );
}

// ---------- Doshas and Manglik ----------

type DoshaStatusKey = 'matching.doshaAbsent' | 'matching.doshaCancelled' | 'matching.doshaPresent';

function doshaStatus(
  present: boolean,
  cancelled: boolean,
): { tone: StatusTone; key: DoshaStatusKey } {
  if (!present) return { tone: 'exalted', key: 'matching.doshaAbsent' };
  if (cancelled) return { tone: 'own', key: 'matching.doshaCancelled' };
  return { tone: 'enemy', key: 'matching.doshaPresent' };
}

function DoshaCard({ result }: { result: MatchResult }) {
  const { t } = useTranslation();
  const cancelled = (dosha: 'nadi' | 'bhakoot') =>
    result.cancellations.some((c) => c.dosha === dosha);
  const rows = [
    {
      key: 'nadi',
      label: t('matching.nadiLabel'),
      present: result.nadiDosha,
      text: t('matching.nadiDosha'),
    },
    {
      key: 'bhakoot',
      label: t('matching.bhakootLabel'),
      present: result.bhakootDosha,
      text: t('matching.bhakootDosha'),
    },
  ] as const;

  return (
    <InfoCard icon="shield-checkmark-outline" title={t('matching.doshas')}>
      {!result.nadiDosha && !result.bhakootDosha && (
        <AppText size={15}>{t('matching.noDosha')}</AppText>
      )}
      <View style={styles.doshaRows}>
        {rows.map((row) => {
          const status = doshaStatus(row.present, cancelled(row.key));
          return (
            <View key={row.key} style={styles.doshaRow}>
              <View style={styles.doshaHead}>
                <AppText size={15} weight="bold" style={styles.flex}>
                  {row.label}
                </AppText>
                <Tag tone={status.tone} text={t(status.key)} />
              </View>
              {row.present && (
                <AppText size={13.5} color="inkMuted">
                  {row.text}
                </AppText>
              )}
            </View>
          );
        })}
      </View>
      {result.cancellations.map((c) => (
        <View key={c.rule} style={styles.cancelRow}>
          <Ionicons name="checkmark-circle" size={18} color={colors.success} />
          <AppText size={13.5} color="success" style={styles.flex}>
            {t('matching.cancelled', { rule: t(`matching.rule.${c.rule}`) })}
          </AppText>
        </View>
      ))}
      <View style={styles.note}>
        <Ionicons name="information-circle-outline" size={16} color={colors.goldText} />
        <AppText size={12.5} color="inkMuted" style={styles.flex}>
          {t('matching.scoreNote')}
        </AppText>
      </View>
    </InfoCard>
  );
}

const manglikTone: Record<ManglikStatus, StatusTone> = {
  manglik: 'enemy',
  anshik: 'own',
  none: 'exalted',
};

function ManglikCard({ result }: { result: MatchResult }) {
  const { t } = useTranslation();
  const { boy, girl } = result;
  const summaryKey =
    boy.manglik.isManglik && girl.manglik.isManglik
      ? 'matching.manglikBoth'
      : result.manglikMismatch
        ? 'matching.manglikMismatch'
        : 'matching.manglikNone';
  const people = [
    { key: 'boy', name: boy.name, role: t('matching.boy'), status: manglikStatus(boy.manglik) },
    { key: 'girl', name: girl.name, role: t('matching.girl'), status: manglikStatus(girl.manglik) },
  ];
  const anyAnshik = people.some((p) => p.status === 'anshik');
  return (
    <InfoCard icon="flame-outline" iconColor={colors.saffron} title={t('matching.manglikTitle')}>
      <AppText size={15}>{t(summaryKey)}</AppText>
      {anyAnshik && (
        <AppText size={12.5} color="inkMuted">
          {t('matching.manglikAnshikNote')}
        </AppText>
      )}
      <View style={styles.people}>
        {people.map((p) => {
          const status = t(manglikStatusKey[p.status]);
          return (
            <View
              key={p.key}
              style={styles.personTile}
              accessible
              accessibilityLabel={t('matching.personManglik', { name: p.name, status })}
            >
              <Initial name={p.name} size={38} dark={false} />
              <AppText size={14} weight="bold" align="center" numberOfLines={1}>
                {p.name}
              </AppText>
              <AppText size={12} color="inkMuted" align="center" numberOfLines={1}>
                {p.role}
              </AppText>
              <Tag tone={manglikTone[p.status]} text={status} center />
            </View>
          );
        })}
      </View>
    </InfoCard>
  );
}

// ---------- Tabs ----------

interface PagerPage {
  key: string;
  label: string;
  content: ReactNode;
}

/** Pages that also swipe sideways; the pager takes the height of the page shown. */
function MatchPages({
  pages,
  index,
  onChange,
  minHeight,
}: {
  pages: PagerPage[];
  index: number;
  onChange: (next: number) => void;
  /** Keeps a short page from clamping the scroll (see useStickyTabs). */
  minHeight: number;
}) {
  const scroller = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const current = pages[index] ?? pages[0];

  // Follow the chips: jump to the chosen page (a swipe already is there). Jump, don't glide: a
  // glide passes over the pages in between and its scroll end could pick one of them.
  useEffect(() => {
    if (width > 0) scroller.current?.scrollTo({ x: index * width, animated: false });
  }, [index, width]);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEnabled={pages.length > 1}
          directionalLockEnabled
          style={{ height: current ? pagerHeight(heights, current.key) : undefined, minHeight }}
          onMomentumScrollEnd={(e) => {
            const next = Math.round(e.nativeEvent.contentOffset.x / width);
            if (next !== index && pages[next]) onChange(next);
          }}
        >
          {pages.map((page) => (
            <View key={page.key} style={{ width }}>
              <View
                onLayout={(e) => {
                  const height = e.nativeEvent.layout.height;
                  setHeights((h) => (h[page.key] === height ? h : { ...h, [page.key]: height }));
                }}
              >
                {page.content}
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

/** The shown page's height; until it's measured, the last known one (undefined: natural). */
function pagerHeight(heights: Record<string, number>, key: string): number | undefined {
  const known = Object.values(heights);
  return heights[key] ?? (known.length > 0 ? Math.max(...known) : undefined);
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },

  hero: {
    borderRadius: 24,
    overflow: 'hidden',
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 22,
    alignItems: 'center',
    gap: 18,
    shadowColor: colors.night,
    shadowOpacity: 0.18,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },
  heroRings: { position: 'absolute', top: 0, right: 0 },
  couple: { flexDirection: 'row', alignItems: 'flex-start', alignSelf: 'stretch' },
  person: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  joiner: { flexDirection: 'row', alignItems: 'center', height: 50, width: 72 },
  joinLine: { flex: 1, height: 1, backgroundColor: 'rgba(214,174,104,0.45)' },
  heartBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroFoot: { alignSelf: 'stretch', alignItems: 'center', gap: 6 },

  table: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  kootaRow: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.rowDivider },
  rowStripe: { backgroundColor: colors.rowStripe },
  kootaHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  index: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginTop: 1,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    height: 6,
    borderRadius: 3,
    marginLeft: 40,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: { height: 6, borderRadius: 3 },
  attrs: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginLeft: 40 },
  attr: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  attrValue: { flexShrink: 1 },

  doshaRows: { gap: 10 },
  doshaRow: {
    gap: 4,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.rowStripe,
    borderWidth: 1,
    borderColor: colors.rowDivider,
  },
  doshaHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cancelRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },

  people: { flexDirection: 'row', gap: 10 },
  personTile: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: 18,
    backgroundColor: colors.rowStripe,
    borderWidth: 1,
    borderColor: colors.rowDivider,
  },
});
