import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useSaturnTable } from '@/features/astrology/api';
import { SectionHead, Tag } from '@/features/astrology/KundliSections';
import {
  dhaiyaTypeKey,
  formatShaniDate,
  type ShaniDayEdge,
  getShaniStatus,
  getShaniTimeline,
  sadeSatiPhaseKey,
  sadeSatiSigns,
  shaniTimelineStatusKey,
  shaniTone,
  type DhaiyaPeriod,
  type SadeSatiCycle,
  type ShaniStatus,
  type ShaniTimeline,
  type ShaniTimelineStatus,
} from '@/features/astrology/shani';
import type { BirthInput, ChartResult, TransitTable } from '@/features/astrology/types';
import { errorMessage } from '@/lib/errors';
import { useNow } from '@/lib/useNow';
import { colors, statusTones, touchTarget, type StatusTone } from '@/theme';

/** Transits tab: Shani Sade Sati and Dhaiya from Saturn today and over the lifetime. */
export function TransitsSection({ chart, birth }: { chart: ChartResult; birth?: BirthInput }) {
  const { t } = useTranslation();
  const saturn = useSaturnTable();
  return (
    <View style={styles.section}>
      <SectionHead
        title={t('shani.analysisTitle')}
        sub={t('shani.analysisSub', { moonSign: t(`astro.sign.${chart.moonSign}`) })}
      />
      {saturn.data ? (
        <ShaniAnalysis chart={chart} birth={birth} table={saturn.data.table} />
      ) : saturn.isError ? (
        <View style={[styles.card, styles.centerCard]}>
          <AppText size={13.5} align="center">
            {errorMessage(saturn.error, t)}
          </AppText>
          <Button
            title={t('common.retry')}
            variant="secondary"
            fullWidth={false}
            onPress={() => void saturn.refetch()}
          />
        </View>
      ) : (
        <View style={[styles.card, styles.centerCard]} accessibilityLabel={t('common.loading')}>
          <ActivityIndicator color={colors.gold} />
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => router.navigate('/consult')}
        style={({ pressed }) => [styles.goldButton, styles.talk, pressed && styles.pressed]}
      >
        <AppText size={14} weight="bold" color="ink" align="center" style={styles.stretch}>
          {t('kundli.talk')}
        </AppText>
      </Pressable>
    </View>
  );
}

const DAY_MS = 86_400_000;
const YEAR_MS = 365.2425 * DAY_MS;

function useShani(chart: ChartResult, birth: BirthInput | undefined, table: TransitTable) {
  const now = useNow();
  return useMemo(() => {
    const kundli = { moonSign: chart.moonSign, ...(birth ? { birth } : {}) };
    try {
      const status = getShaniStatus(kundli, new Date(now), table);
      const timeline = birth ? getShaniTimeline(kundli, table, { now: new Date(now) }) : null;
      return { status, timeline };
    } catch {
      // Bad birth date/zone or a broken table: show nothing rather than wrong dates.
      return null;
    }
  }, [chart.moonSign, birth, table, now]);
}

function ShaniAnalysis({
  chart,
  birth,
  table,
}: {
  chart: ChartResult;
  birth: BirthInput | undefined;
  table: TransitTable;
}) {
  const { t, i18n } = useTranslation();
  const shani = useShani(chart, birth, table);
  if (!shani) {
    return (
      <View style={styles.card}>
        <AppText size={13.5}>{t('shani.reason.outOfRange')}</AppText>
      </View>
    );
  }
  const { status, timeline } = shani;
  const lang = i18n.language;
  const day = (d: Date | null, edge: ShaniDayEdge) => (d ? formatShaniDate(d, lang, { edge }) : '');
  const cycle =
    timeline?.sadeSati.find((c) => c.status === 'current') ??
    timeline?.sadeSati.find((c) => c.status === 'upcoming');

  return (
    <>
      <View style={styles.block}>
        <SectionHead title={t('shani.nowHead')} />
        <View style={styles.stack}>
          <StatusRow
            label={t('shani.sadeSati')}
            active={status.sadeSati.active || status.sadeSati.paused}
            paused={status.sadeSati.paused}
            value={sadeSatiLine(status, timeline, t, day)}
          />
          <StatusRow
            label={t('shani.dhaiyaTitle')}
            active={status.dhaiya.active || status.dhaiya.paused}
            paused={status.dhaiya.paused}
            value={dhaiyaLine(status, timeline, t, day)}
          />
        </View>
        <View style={styles.card}>
          {status.reasons.map((key) => (
            <View key={key} style={styles.reasonRow}>
              <View style={styles.reasonDot} />
              <AppText size={13.5} style={styles.flex}>
                {t(key, {
                  saturnSign: status.saturnSign ? t(`astro.sign.${status.saturnSign}`) : '',
                  moonSign: t(`astro.sign.${status.moonSign}`),
                  house: status.house ?? '',
                })}
              </AppText>
            </View>
          ))}
        </View>
      </View>

      {cycle && <CyclePhases cycle={cycle} moonSign={chart.moonSign} />}

      {timeline && <LifetimeTimeline timeline={timeline} />}

      <AppText size={12.5} color="inkMuted">
        {t('shani.rule')}
      </AppText>
    </>
  );
}

function sadeSatiLine(
  status: ShaniStatus,
  timeline: ShaniTimeline | null,
  t: TFunction,
  day: (d: Date | null, edge: ShaniDayEdge) => string,
): string {
  const s = status.sadeSati;
  if (s.phase !== null) {
    return t('shani.phaseUntil', {
      phase: t(sadeSatiPhaseKey[s.phase]),
      end: day(s.phaseEnd, 'end'),
    });
  }
  if (s.paused) return t('shani.resumes', { end: day(s.cycleEnd, 'end') });
  const next = timeline?.sadeSati.find((c) => c.status === 'upcoming');
  return next
    ? t('shani.nextFrom', { start: day(next.start, 'start'), end: day(next.end, 'end') })
    : t('shani.noneAhead');
}

function dhaiyaLine(
  status: ShaniStatus,
  timeline: ShaniTimeline | null,
  t: TFunction,
  day: (d: Date | null, edge: ShaniDayEdge) => string,
): string {
  const d = status.dhaiya;
  if (d.type !== null && (d.active || d.paused)) {
    return t('shani.phaseUntil', { phase: t(dhaiyaTypeKey[d.type]), end: day(d.end, 'end') });
  }
  const next = timeline?.dhaiya.find((p) => p.status === 'upcoming');
  return next
    ? t('shani.nextTyped', { type: t(dhaiyaTypeKey[next.type]), start: day(next.start, 'start') })
    : t('shani.noneAhead');
}

function StatusRow({
  label,
  value,
  active,
  paused,
}: {
  label: string;
  value: string;
  active: boolean;
  paused: boolean;
}) {
  const { t } = useTranslation();
  const tone = shaniTone(active);
  return (
    <View style={styles.rowCard} accessible>
      <View style={[styles.rowIcon, { backgroundColor: statusTones[tone].bg }]}>
        <Ionicons name={active ? 'alert' : 'checkmark'} size={18} color={statusTones[tone].fg} />
      </View>
      <View style={styles.flex}>
        <AppText size={15} weight="bold">
          {label}
        </AppText>
        <AppText size={12.5} color="inkMuted">
          {value}
        </AppText>
      </View>
      <Tag
        tone={tone}
        text={t(paused ? 'shani.paused' : active ? 'shani.active' : 'shani.notActive')}
      />
    </View>
  );
}

const dotStyle = (status: ShaniTimelineStatus) =>
  status === 'current' ? styles.dotNow : status === 'past' ? styles.dotPast : styles.dotNext;

/** The running (or next) cycle's three phases. */
function CyclePhases({
  cycle,
  moonSign,
}: {
  cycle: SadeSatiCycle;
  moonSign: ChartResult['moonSign'];
}) {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const signs = sadeSatiSigns(moonSign);
  const phaseSign = (phase: 1 | 2 | 3) => signs[phase - 1] ?? moonSign;
  return (
    <View style={styles.block}>
      <SectionHead
        title={t(cycle.status === 'current' ? 'shani.currentCycle' : 'shani.nextCycle')}
      />
      <View style={styles.listCard}>
        {cycle.phases.map((p, i) => {
          const state: ShaniTimelineStatus =
            p.end.getTime() <= now ? 'past' : p.start.getTime() <= now ? 'current' : 'upcoming';
          return (
            <View key={p.phase} style={[styles.timelineRow, i > 0 && styles.divider]}>
              <View style={[styles.dot, dotStyle(state)]} />
              <View style={styles.flex}>
                <AppText size={14.5} weight="bold">
                  {t(sadeSatiPhaseKey[p.phase])}
                </AppText>
                <AppText size={12.5} color="inkMuted">
                  {t('shani.saturnIn', { sign: t(`astro.sign.${phaseSign(p.phase)}`) })}
                </AppText>
              </View>
              <AppText size={12.5} color="inkMuted" style={styles.span}>
                {`${formatShaniDate(p.start, i18n.language, { edge: 'start' })}\n${formatShaniDate(p.end, i18n.language, { edge: 'end' })}`}
              </AppText>
            </View>
          );
        })}
      </View>
      {cycle.segments.some((s) => s.phase === null) && (
        <AppText size={12.5} color="inkMuted">
          {t('shani.loopNote')}
        </AppText>
      )}
    </View>
  );
}

type TimelineItem =
  { kind: 'sadeSati'; item: SadeSatiCycle } | { kind: 'dhaiya'; item: DhaiyaPeriod };

const timelineTone: Record<ShaniTimelineStatus, StatusTone> = {
  past: 'shadow',
  current: 'doshaPresent',
  upcoming: 'own',
};

/** Every Sade Sati and Dhaiya from birth to age 100, oldest first. */
function LifetimeTimeline({ timeline }: { timeline: ShaniTimeline }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const items: TimelineItem[] = [
    ...timeline.sadeSati.map((item) => ({ kind: 'sadeSati' as const, item })),
    ...timeline.dhaiya.map((item) => ({ kind: 'dhaiya' as const, item })),
  ].sort((a, b) => a.item.start.getTime() - b.item.start.getTime());
  const birth = timeline.from.getTime();
  const age = (d: Date) => Math.max(0, Math.floor((d.getTime() - birth) / YEAR_MS));
  const month = (d: Date) => formatShaniDate(d, i18n.language, { monthOnly: true });

  return (
    <View style={styles.block}>
      <SectionHead title={t('shani.lifetimeHead')} sub={t('shani.lifetimeSub')} />
      <View style={styles.listCard}>
        {items.map(({ kind, item }, i) => {
          const expandable = kind === 'sadeSati';
          const expanded = open === i;
          const label = kind === 'sadeSati' ? t('shani.sadeSati') : t(dhaiyaTypeKey[item.type]);
          return (
            <View key={`${kind}-${String(item.start.getTime())}`} style={i > 0 && styles.divider}>
              <Pressable
                accessibilityRole={expandable ? 'button' : undefined}
                accessibilityState={expandable ? { expanded } : undefined}
                disabled={!expandable}
                onPress={() => setOpen(expanded ? null : i)}
                style={({ pressed }) => [styles.timelineRow, pressed && styles.pressed]}
              >
                <View style={[styles.dot, dotStyle(item.status)]} />
                <View style={styles.flex}>
                  <View style={styles.titleRow}>
                    <AppText size={14.5} weight="bold" numberOfLines={1} style={styles.shrink}>
                      {label}
                    </AppText>
                    <Tag
                      tone={timelineTone[item.status]}
                      text={t(shaniTimelineStatusKey[item.status])}
                    />
                  </View>
                  <AppText size={12.5} color="inkMuted">
                    {`${month(item.start)} – ${month(item.end)} · ${t('shani.age', {
                      from: age(item.start),
                      to: age(item.end),
                    })}`}
                  </AppText>
                </View>
                {expandable && (
                  <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.inkMuted}
                  />
                )}
              </Pressable>
              {kind === 'sadeSati' && expanded && (
                <View style={styles.subList}>
                  {item.phases.map((p) => (
                    <View key={p.phase} style={styles.subRow}>
                      <AppText size={13} style={styles.flex}>
                        {t(sadeSatiPhaseKey[p.phase])}
                      </AppText>
                      <AppText size={12.5} color="inkMuted">
                        {`${formatShaniDate(p.start, i18n.language, { edge: 'start' })} – ${formatShaniDate(p.end, i18n.language, { edge: 'end' })}`}
                      </AppText>
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </View>
      {!timeline.coversRange && (
        <AppText size={12.5} color="inkMuted">
          {t('shani.partialRange')}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  stretch: { alignSelf: 'stretch' },
  pressed: { opacity: 0.75 },
  section: { gap: 14 },
  block: { gap: 12, marginTop: 10 },
  stack: { gap: 10 },
  card: {
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  centerCard: { alignItems: 'center', paddingVertical: 24, gap: 12 },
  rowCard: {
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
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  reasonDot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: colors.gold },
  listCard: {
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.rowDivider },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: touchTarget,
    paddingVertical: 8,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  span: { textAlign: 'right' },
  dot: { width: 14, height: 14, borderRadius: 7 },
  dotNow: { backgroundColor: colors.gold, borderWidth: 3, borderColor: '#F2E2C6' },
  dotPast: { backgroundColor: '#C9C4D6' },
  dotNext: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.violet },
  subList: { paddingBottom: 10, paddingLeft: 26, gap: 6 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  goldButton: {
    minHeight: 48,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  talk: { marginTop: 10 },
});
