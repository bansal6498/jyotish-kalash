import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { BirthDetailsTable } from '@/features/astrology/BirthDetailsTable';
import {
  ChartsSection,
  DashaSection,
  KundliOverview,
  ManglikSection,
  PlanetsSection,
} from '@/features/astrology/KundliSections';
import type { BirthInput, KundliResponse } from '@/features/astrology/types';

export const KUNDLI_SECTIONS = ['charts', 'planets', 'dasha', 'manglik', 'birth'] as const;
export type KundliSection = (typeof KUNDLI_SECTIONS)[number];

/** A calculated Kundli: notes, overview, then Charts / Planets / Dasha / Manglik / Birth details. */
export function KundliView({
  kundli,
  birth,
  initialSection = 'charts',
}: {
  kundli: KundliResponse;
  /** The entered birth details; the Birth details tab shows only when they're known. */
  birth?: BirthInput;
  initialSection?: KundliSection;
}) {
  const { t } = useTranslation();
  const [picked, setSection] = useState<KundliSection>(initialSection);
  const section = picked === 'birth' && !birth ? 'charts' : picked;
  const { chart } = kundli;
  return (
    <>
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
      <KundliOverview chart={chart} />
      <SegmentedTabs
        accessibilityLabel={t('kundli.title')}
        options={[
          { value: 'charts', label: t('kundli.tabCharts') },
          { value: 'planets', label: t('kundli.tabPlanets') },
          { value: 'dasha', label: t('kundli.tabDasha') },
          { value: 'manglik', label: t('kundli.tabManglik') },
          ...(birth ? [{ value: 'birth' as const, label: t('matching.birthDetails') }] : []),
        ]}
        value={section}
        onChange={setSection}
      />
      {section === 'charts' && <ChartsSection chart={chart} />}
      {section === 'planets' && <PlanetsSection chart={chart} />}
      {section === 'dasha' && <DashaSection chart={chart} />}
      {section === 'manglik' && <ManglikSection chart={chart} />}
      {section === 'birth' && birth && (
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
      )}
    </>
  );
}
