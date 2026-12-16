import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { BirthDetailsTable } from '@/features/astrology/BirthDetailsTable';
import { BirthPanchangTable } from '@/features/astrology/BirthPanchang';
import { ChipTabs, type ChipTab } from '@/components/ChipTabs';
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
  const setSection = (next: KundliSection) => {
    setPicked(next);
    // Each section starts at its top.
    scroller.current?.scrollTo({ y: 0, animated: false });
  };
  const section = picked === 'birth' && !birth ? 'charts' : picked;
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
  return (
    <Screen
      // Re-mount on a language switch: Android keeps the old text measurements and clips labels.
      key={i18n.language}
      header={header}
      edges={[]}
      headerOverlap={KUNDLI_HEADER_RADIUS}
      scrollRef={scroller}
      {...(onRefresh ? { onRefresh, refreshing: refreshing ?? false } : {})}
    >
      <View style={styles.body}>
        <ChipTabs tabs={tabs} value={section} onChange={setSection} />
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
        {section === 'charts' && <ChartsSection chart={chart} />}
        {section === 'planets' && <PlanetsSection chart={chart} />}
        {section === 'dasha' && <DashaSection chart={chart} />}
        {section === 'dosha' && <DoshaSection chart={chart} />}
        {section === 'transits' && <TransitsSection chart={chart} birth={birth} />}
        {section === 'numerology' && <NumerologySection birthDate={birth?.birthDate} />}
        {section === 'birth' && birth && (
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
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Screen pads 16; the Kundli pages use 20 at the sides and a little more at the top.
  body: { marginHorizontal: 4, paddingTop: 6, paddingBottom: 8, gap: 16 },
  birth: { gap: 12 },
});
