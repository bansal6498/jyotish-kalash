import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { useKundli } from '@/features/astrology/api';
import {
  ChartsSection,
  DashaSection,
  KundliOverview,
  ManglikSection,
  PlanetsSection,
} from '@/features/astrology/KundliSections';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { errorMessage } from '@/lib/errors';

type Section = 'charts' | 'planets' | 'dasha' | 'manglik';

export default function KundliScreen() {
  const { t } = useTranslation();
  const profiles = useBirthProfiles();
  const [section, setSection] = useState<Section>('charts');

  const list = profiles.data ?? [];
  // The user's own Kundli: the primary birth profile.
  const profileId = (list.find((p) => p.isPrimary) ?? list[0])?.id;
  const kundli = useKundli(profileId);

  const header = (
    <Header
      title={t('kundli.title')}
      back={false}
      right={
        <Button
          title={t('kundli.matchingCta')}
          variant="ghost"
          fullWidth={false}
          onPress={() => router.push('/matching')}
        />
      }
    />
  );

  if (profiles.data === undefined) {
    return (
      <Screen edges={['top']} header={header} scroll={false}>
        {profiles.isError ? (
          <ErrorState
            message={errorMessage(profiles.error, t)}
            onRetry={() => void profiles.refetch()}
          />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }

  if (list.length === 0) {
    return (
      <Screen edges={['top']} header={header} scroll={false}>
        <EmptyState
          icon="planet-outline"
          title={t('kundli.noProfiles')}
          body={t('kundli.noProfilesHint')}
          actionLabel={t('kundli.addProfile')}
          onAction={() => router.push('/birth-profiles/new')}
        />
      </Screen>
    );
  }

  const data = kundli.data;
  return (
    <Screen
      edges={['top']}
      header={header}
      refreshing={kundli.isRefetching}
      onRefresh={() => void kundli.refetch()}
    >
      {data === undefined ? (
        kundli.isError ? (
          <ErrorState
            message={errorMessage(kundli.error, t)}
            onRetry={() => void kundli.refetch()}
          />
        ) : (
          <LoadingState label={t('kundli.calculating')} />
        )
      ) : (
        <>
          {data.isStale && (
            <Card tone="muted">
              <AppText variant="caption">{t('kundli.stale')}</AppText>
            </Card>
          )}
          {data.chart.timeUnknown && (
            <Card tone="muted">
              <AppText variant="caption">{t('kundli.timeUnknown')}</AppText>
            </Card>
          )}
          <KundliOverview chart={data.chart} />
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
          {section === 'charts' && <ChartsSection chart={data.chart} />}
          {section === 'planets' && <PlanetsSection chart={data.chart} />}
          {section === 'dasha' && <DashaSection chart={data.chart} />}
          {section === 'manglik' && <ManglikSection chart={data.chart} />}
        </>
      )}
    </Screen>
  );
}
