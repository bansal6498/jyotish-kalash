import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { BirthDetailsTable } from '@/features/astrology/BirthDetailsTable';
import { BirthPanchangTable } from '@/features/astrology/BirthPanchang';
import {
  ChipTabs,
  PinnedChipTabs,
  StickyChipTabs,
  useStickyTabs,
  type ChipTab,
} from '@/components/ChipTabs';
import { KUNDLI_HEADER_RADIUS, KundliHeader, PdfButton } from '@/features/astrology/KundliHeader';
import {
  ChartsSection,
  DashaSection,
  DoshaSection,
  PlanetsSection,
} from '@/features/astrology/KundliSections';
import { NumerologySection } from '@/features/astrology/NumerologySection';
import { TransitsSection } from '@/features/astrology/TransitsSection';
import type { BirthInput, KundliResponse } from '@/features/astrology/types';
import { useKundliPdf } from '@/features/astrology/useKundliPdf';
import { SerifText } from '@/features/home/ui';
import { formatDisplayTime, formatShortDate } from '@/lib/dates';

export const KUNDLI_SECTIONS = [
  'charts',
  'planets',
  'dasha',
  'dosha',
  'transits',
  'numerology',
  'birth',
] as const;
export type KundliSection = (typeof KUNDLI_SECTIONS)[number];

/** Section order for the tabs and the swipe pager; Birth details only when known. */
function sectionOrder(birth: BirthInput | undefined): KundliSection[] {
  return KUNDLI_SECTIONS.filter((k) => k !== 'birth' || birth);
}

/** "14 Aug 1996 · 5:20 am · Lucknow" under the name. */
function useBirthLine(birth: BirthInput | undefined): string | undefined {
  const { i18n } = useTranslation();
  if (!birth) return undefined;
  const language = i18n.language;
  return [
    formatShortDate(birth.birthDate, language),
    birth.birthTime ? formatDisplayTime(birth.birthTime, language) : undefined,
    birth.placeName.split(',')[0],
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * A Kundli page: navy header with the person and the section tabs, then the chosen section.
 * Until the Kundli is ready, `placeholder` (loading or error) shows instead of the section.
 */
export function KundliPage({
  name,
  birth,
  kundli,
  placeholder,
  initialSection = 'charts',
  refreshing,
  onRefresh,
}: {
  name: string;
  /** The entered birth details; the Birth details tab shows only when they're known. */
  birth?: BirthInput | undefined;
  kundli?: KundliResponse | undefined;
  placeholder?: ReactNode;
  initialSection?: KundliSection | undefined;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [picked, setPicked] = useState<KundliSection>(initialSection);
  const scroller = useRef<ScrollViewInstance>(null);
  const pager = useRef<ScrollViewInstance>(null);
  const sticky = useStickyTabs(scroller);
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const setSection = (next: KundliSection, fromSwipe = false) => {
    setPicked(next);
    // Keep the tabs stuck if they are, with the section starting just under them.
    sticky.settle();
    if (!fromSwipe) {
      const i = sectionOrder(birth).indexOf(next);
      // Jump, don't glide: a glide passes over (and could settle on) the sections in between.
      pager.current?.scrollTo({ x: i * width, animated: false });
    }
  };
  const section = picked === 'birth' && !birth ? 'charts' : picked;
  const order = sectionOrder(birth);
  const sectionIndex = Math.max(0, order.indexOf(section));
  // Keep the pager on the chosen section when its width becomes known or changes.
  useEffect(() => {
    if (width > 0) pager.current?.scrollTo({ x: sectionIndex * width, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width]);
  const birthLine = useBirthLine(birth);
  const pdf = useKundliPdf(kundli, birth);

  const tabs: ChipTab<KundliSection>[] = [
    { value: 'charts', label: t('kundli.tabChart') },
    { value: 'planets', label: t('kundli.tabPlanets') },
    { value: 'dasha', label: t('kundli.tabDasha') },
    { value: 'dosha', label: t('kundli.tabDosha') },
    { value: 'transits', label: t('kundli.tabTransits') },
    { value: 'numerology', label: t('kundli.tabNumerology') },
    ...(birth ? [{ value: 'birth' as const, label: t('kundli.tabBirth') }] : []),
  ];

  const header = (
    <KundliHeader
      title={t('kundli.title')}
      name={kundli?.name ?? name}
      birthLine={birthLine}
      right={<PdfButton onPress={() => void pdf.download()} busy={pdf.busy} />}
    />
  );

  if (!kundli) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
        <View style={styles.body}>
          <ChipTabs tabs={tabs} value={section} onChange={setSection} />
          {placeholder}
        </View>
      </Screen>
    );
  }
  const { chart } = kundli;
  const renderSection = (key: KundliSection) => {
    switch (key) {
      case 'charts':
        return <ChartsSection chart={chart} />;
      case 'planets':
        return <PlanetsSection chart={chart} />;
      case 'dasha':
        return <DashaSection chart={chart} />;
      case 'dosha':
        return <DoshaSection chart={chart} />;
      case 'transits':
        return <TransitsSection chart={chart} birth={birth} />;
      case 'numerology':
        return <NumerologySection birthDate={birth?.birthDate} />;
      case 'birth':
        return birth ? (
          <View style={styles.birth}>
            <SerifText size={22} accessibilityRole="header">
              {t('kundli.tabBirth')}
            </SerifText>
            <BirthDetailsTable
              columns={[
                {
                  input: birth,
                  astro: {
                    moonSign: chart.moonSign,
                    nakshatra: chart.moonNakshatra,
                    pada: chart.moonPada,
                    manglik: chart.manglik,
                  },
                },
              ]}
            />
            <BirthPanchangTable birth={birth} chart={chart} />
          </View>
        ) : null;
    }
  };
  return (
    <Screen
      // Re-mount on a language switch: Android keeps the old text measurements and clips labels.
      key={i18n.language}
      header={header}
      edges={[]}
      headerOverlap={KUNDLI_HEADER_RADIUS}
      // The section tabs stay in view while the section scrolls.
      overlay={
        <PinnedChipTabs
          sticky={sticky}
          inset={20}
          tabs={tabs}
          value={section}
          onChange={setSection}
        />
      }
      scrollRef={scroller}
      onScroll={sticky.onScroll}
      onScrollLayout={sticky.onViewport}
      {...(onRefresh ? { onRefresh, refreshing: refreshing ?? false } : {})}
    >
      <StickyChipTabs
        sticky={sticky}
        inset={20}
        tabs={tabs}
        value={section}
        onChange={setSection}
      />
      <View style={styles.body}>
        {kundli.isStale && (
          <Card tone="muted">
            <AppText variant="caption">{t('kundli.stale')}</AppText>
          </Card>
        )}
        {chart.timeUnknown && (
          <Card tone="muted">
            <AppText variant="caption">{t('kundli.timeUnknown')}</AppText>
          </Card>
        )}
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && (
            <ScrollView
              ref={pager}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              directionalLockEnabled
              style={{ height: pagerHeight(heights, section), minHeight: sticky.minHeight }}
              onMomentumScrollEnd={(e) => {
                const next = order[Math.round(e.nativeEvent.contentOffset.x / width)];
                if (next && next !== section) setSection(next, true);
              }}
            >
              {order.map((key, i) => (
                <View key={key} style={{ width }}>
                  {/* Only the shown section and its neighbours are built. */}
                  {Math.abs(i - sectionIndex) <= 1 && (
                    <View
                      onLayout={(e) => {
                        const height = e.nativeEvent.layout.height;
                        setHeights((h) => (h[key] === height ? h : { ...h, [key]: height }));
                      }}
                    >
                      {renderSection(key)}
                    </View>
                  )}
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Screen>
  );
}

/** The shown section's height; until it's measured, the last known one (undefined: natural). */
function pagerHeight(heights: Record<string, number>, key: string): number | undefined {
  const known = Object.values(heights);
  return heights[key] ?? (known.length > 0 ? Math.max(...known) : undefined);
}

const styles = StyleSheet.create({
  // Screen pads 16; the Kundli pages use 20 at the sides and a little more at the top.
  body: { marginHorizontal: 4, paddingBottom: 8, gap: 16 },
  birth: { gap: 12 },
});
