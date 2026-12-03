import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { NorthIndianChart } from '@/features/astrology/NorthIndianChart';
import {
  currentChain,
  formatDegrees,
  wallDate,
  type ChartResult,
  type DashaPeriod,
  type Varga,
} from '@/features/astrology/types';
import { formatShortDate } from '@/lib/dates';
import { colors, radius, spacing, touchTarget } from '@/theme';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
      <AppText weight="medium">{value}</AppText>
    </View>
  );
}

export function KundliOverview({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  return (
    <Card>
      <View style={styles.facts}>
        <Fact
          label={t('kundli.lagna')}
          value={`${t(`astro.sign.${chart.lagna.sign}`)} ${formatDegrees(chart.lagna.degreeInSign)}`}
        />
        <Fact label={t('kundli.moonSign')} value={t(`astro.sign.${chart.moonSign}`)} />
        <Fact
          label={t('kundli.nakshatra')}
          value={t('kundli.padaValue', {
            nakshatra: t(`astro.nakshatra.${chart.moonNakshatra}`),
            pada: chart.moonPada,
          })}
        />
        <Fact
          label={t('kundli.manglik')}
          value={chart.manglik.isManglik ? t('kundli.yes') : t('kundli.no')}
        />
      </View>
    </Card>
  );
}

const OTHER_VARGAS: readonly Varga[] = ['d2', 'd3', 'd7', 'd10', 'd12'];

export function ChartsSection({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [other, setOther] = useState<Varga>('d10');
  const size = Math.min(width - spacing.lg * 2, 420);
  const retrograde = useMemo(
    () => new Set(chart.planets.filter((p) => p.isRetrograde).map((p) => p.planet)),
    [chart.planets],
  );

  const render = (varga: Varga) => {
    const data = chart.vargas.find((v) => v.varga === varga);
    if (!data) return null;
    const title = t(`astro.varga.${varga}`);
    return (
      <View style={styles.chartBlock}>
        <AppText variant="heading">{title}</AppText>
        <NorthIndianChart
          lagna={data.lagna}
          placements={data.planets}
          retrograde={retrograde}
          label={t('kundli.chartLabel', { varga: title })}
          size={size}
        />
      </View>
    );
  };

  return (
    <View style={styles.section}>
      {render('d1')}
      {render('d9')}
      <AppText variant="caption" color="textMuted">
        {t('kundli.retrogradeNote')}
      </AppText>
      <AppText variant="heading">{t('kundli.otherCharts')}</AppText>
      <SegmentedTabs
        accessibilityLabel={t('kundli.otherCharts')}
        options={OTHER_VARGAS.map((v) => ({ value: v, label: t(`astro.varga.${v}`) }))}
        value={other}
        onChange={setOther}
      />
      {render(other)}
    </View>
  );
}

export function PlanetsSection({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  return (
    <View style={styles.list}>
      {chart.planets.map((p) => (
        <View key={p.planet} style={styles.planetRow}>
          <View style={styles.planetHead}>
            <AppText weight="bold" style={styles.flex}>
              {t(`astro.planet.${p.planet}`)}
            </AppText>
            {p.isRetrograde && <Badge text={t('kundli.retrograde')} />}
            {p.isCombust && <Badge text={t('kundli.combust')} />}
          </View>
          <AppText>
            {`${t(`astro.sign.${p.sign}`)} ${formatDegrees(p.degreeInSign)} · ${t('kundli.houseValue', { house: p.house })}`}
          </AppText>
          <AppText variant="caption" color="textMuted">
            {`${t('kundli.padaValue', { nakshatra: t(`astro.nakshatra.${p.nakshatra}`), pada: p.pada })} · ${t(
              'kundli.lordOf',
              { lord: t(`astro.planet.${p.nakshatraLord}`) },
            )} · ${t(`astro.dignity.${p.dignity}`)}`}
          </AppText>
        </View>
      ))}
    </View>
  );
}

function Badge({ text }: { text: string }) {
  return (
    <View style={styles.badge}>
      <AppText variant="caption" weight="medium" color="secondary">
        {text}
      </AppText>
    </View>
  );
}

export function DashaSection({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  const chain = useMemo(() => currentChain(chart.dasha), [chart.dasha]);
  const running = new Set(chain);
  return (
    <View style={styles.section}>
      <AppText variant="heading">{t('kundli.dashaTitle')}</AppText>
      {chain.length > 0 && (
        <Card tone="primary">
          <AppText weight="medium">
            {t('kundli.currentChain', {
              chain: chain.map((p) => t(`astro.planet.${p.lord}`)).join(' › '),
            })}
          </AppText>
        </Card>
      )}
      <View style={styles.list}>
        {chart.dasha.map((period) => (
          <DashaRow key={period.start} period={period} running={running} depth={0} />
        ))}
      </View>
    </View>
  );
}

function DashaRow({
  period,
  running,
  depth,
}: {
  period: DashaPeriod;
  running: ReadonlySet<DashaPeriod>;
  depth: number;
}) {
  const { t, i18n } = useTranslation();
  const isRunning = running.has(period);
  const [open, setOpen] = useState(isRunning && depth === 0);
  const lord = t(`astro.planet.${period.lord}`);
  const range = t('kundli.periodRange', {
    from: formatShortDate(wallDate(period.start), i18n.language),
    to: formatShortDate(wallDate(period.end), i18n.language),
  });
  const expandable = period.subPeriods.length > 0;
  const title = depth === 0 ? t('kundli.mahadasha', { lord }) : lord;

  return (
    <View>
      <Pressable
        accessibilityRole={expandable ? 'button' : 'text'}
        accessibilityState={expandable ? { expanded: open } : undefined}
        accessibilityHint={expandable ? t('kundli.showSub', { lord }) : undefined}
        disabled={!expandable}
        onPress={() => setOpen((o) => !o)}
        style={[
          styles.dashaRow,
          { paddingLeft: spacing.lg + depth * spacing.lg },
          isRunning && styles.running,
        ]}
      >
        <View style={styles.flex}>
          <AppText weight={depth === 0 ? 'bold' : 'medium'}>{title}</AppText>
          <AppText variant="caption" color="textMuted">
            {range}
          </AppText>
        </View>
        {isRunning && <Badge text={t('kundli.current')} />}
        {expandable && (
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={colors.textMuted}
          />
        )}
      </Pressable>
      {open &&
        period.subPeriods.map((sub) => (
          <DashaRow key={sub.start} period={sub} running={running} depth={depth + 1} />
        ))}
    </View>
  );
}

export function ManglikSection({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  const m = chart.manglik;
  return (
    <Card tone={m.isManglik ? 'primary' : 'surface'}>
      <AppText variant="heading">
        {m.isManglik ? t('kundli.manglikYes') : t('kundli.manglikNo')}
      </AppText>
      <AppText>{t('kundli.marsFromLagna', { house: m.marsHouseFromLagna })}</AppText>
      <AppText>{t('kundli.marsFromMoon', { house: m.marsHouseFromMoon })}</AppText>
      <AppText variant="caption" color="textMuted">
        {t('kundli.manglikRule')}
      </AppText>
      {m.providerScore !== null && (
        <AppText variant="caption" color="textMuted">
          {t('kundli.providerScore', { score: Math.round(m.providerScore) })}
        </AppText>
      )}
      {m.isManglik && <AppText variant="caption">{t('kundli.manglikAsk')}</AppText>}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: spacing.md },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  fact: { width: '50%', gap: 2, paddingRight: spacing.sm },
  chartBlock: { gap: spacing.sm, alignItems: 'center' },
  list: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  planetRow: {
    gap: 2,
    padding: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  planetHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: {
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.warningSoft,
  },
  dashaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget + spacing.sm,
    paddingRight: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  running: { backgroundColor: colors.primarySoft },
});
