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
import { SerifText } from '@/features/home/ui';
import { colors, spacing, touchTarget } from '@/theme';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact} accessible>
      <AppText variant="caption" color="lavenderMuted" style={styles.factLabel}>
        {label}
      </AppText>
      <AppText weight="bold" color="ivory" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </AppText>
    </View>
  );
}

/** Lagna, Moon sign, Nakshatra and Manglik as tiles; sits inside the navy header. */
export function KundliFacts({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  return (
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
  );
}

const OTHER_VARGAS: readonly Varga[] = ['d2', 'd3', 'd7', 'd10', 'd12'];

export function ChartsSection({ chart }: { chart: ChartResult }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [other, setOther] = useState<Varga>('d10');
  const size = Math.min(width - 40, 420);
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
        <SerifText size={19}>{title}</SerifText>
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
      <SerifText size={19}>{t('kundli.otherCharts')}</SerifText>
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
            <View style={styles.planetDot}>
              <AppText weight="bold" color="gold" style={styles.planetDotText}>
                {t(`astro.planetShort.${p.planet}`)}
              </AppText>
            </View>
            <AppText weight="bold" style={styles.flex}>
              {t(`astro.planet.${p.planet}`)}
            </AppText>
            {p.isRetrograde && <Badge text={t('kundli.retrograde')} />}
            {p.isCombust && <Badge text={t('kundli.combust')} />}
          </View>
          <AppText style={styles.planetBody}>
            {`${t(`astro.sign.${p.sign}`)} ${formatDegrees(p.degreeInSign)} · ${t('kundli.houseValue', { house: p.house })}`}
          </AppText>
          <AppText variant="caption" color="textMuted" style={styles.planetBody}>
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
      <AppText variant="caption" weight="bold" color="goldDeep" style={styles.badgeText}>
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
      <SerifText size={19}>{t('kundli.dashaTitle')}</SerifText>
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
      <View style={styles.manglikHead}>
        <View style={[styles.manglikIcon, m.isManglik && styles.manglikIconOn]}>
          <Ionicons
            name={m.isManglik ? 'alert-circle-outline' : 'checkmark-circle-outline'}
            size={22}
            color={m.isManglik ? '#B4533F' : '#2E7D6B'}
          />
        </View>
        <SerifText size={19} style={styles.flex}>
          {m.isManglik ? t('kundli.manglikYes') : t('kundli.manglikNo')}
        </SerifText>
      </View>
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
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: {
    flexBasis: '45%',
    flexGrow: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(248,246,240,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(248,246,240,0.12)',
  },
  factLabel: { fontSize: 11.5 },
  chartBlock: { gap: spacing.sm, alignItems: 'center' },
  list: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  planetRow: {
    gap: 2,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  planetHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  planetDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.night,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planetDotText: { fontSize: 12 },
  planetBody: { marginLeft: 38 },
  badge: {
    paddingHorizontal: spacing.sm,
    borderRadius: 10,
    backgroundColor: colors.goldWash,
  },
  badgeText: { fontSize: 11.5 },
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
  running: { backgroundColor: colors.goldWash, borderLeftWidth: 3, borderLeftColor: colors.gold },
  manglikHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  manglikIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E3F1EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  manglikIconOn: { backgroundColor: '#FBE8E3' },
});
