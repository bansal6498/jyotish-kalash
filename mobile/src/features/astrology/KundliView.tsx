import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import {
  ChartsSection,
  DashaSection,
  KundliOverview,
  ManglikSection,
  PlanetsSection,
} from '@/features/astrology/KundliSections';
import type { KundliResponse } from '@/features/astrology/types';

type Section = 'charts' | 'planets' | 'dasha' | 'manglik';

/** A calculated Kundli: notes, overview, then Charts / Planets / Dasha / Manglik. */
export function KundliView({ kundli }: { kundli: KundliResponse }) {
  const { t } = useTranslation();
  const [section, setSection] = useState<Section>('charts');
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
        ]}
        value={section}
        onChange={setSection}
      />
      {section === 'charts' && <ChartsSection chart={chart} />}
      {section === 'planets' && <PlanetsSection chart={chart} />}
      {section === 'dasha' && <DashaSection chart={chart} />}
      {section === 'manglik' && <ManglikSection chart={chart} />}
    </>
  );
}
