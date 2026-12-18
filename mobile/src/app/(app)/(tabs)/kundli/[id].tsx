import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { KUNDLI_PREVIEW_ID, useKundli, useLastKundliPreview } from '@/features/astrology/api';
import { KUNDLI_SECTIONS, KundliPage, type KundliSection } from '@/features/astrology/KundliView';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { errorMessage } from '@/lib/errors';

/** A saved birth profile's Kundli, or the last unsaved one (id = KUNDLI_PREVIEW_ID). */
export default function KundliScreen() {
  const { id, section } = useLocalSearchParams<{ id: string; section?: string }>();
  // Home links straight to a section (Planets, Dasha, Dosha). Old links say "manglik".
  const wanted = section === 'manglik' ? 'dosha' : section;
  const initialSection = KUNDLI_SECTIONS.find((s) => s === wanted);
  return id === KUNDLI_PREVIEW_ID ? (
    <PreviewKundli initialSection={initialSection} />
  ) : (
    <SavedKundli id={id} initialSection={initialSection} />
  );
}

/** Edit and delete live on the Saved Kundlis list, not here. */
function SavedKundli({ id, initialSection }: { id: string; initialSection?: KundliSection }) {
  const { t } = useTranslation();
  const kundli = useKundli(id);
  const profile = useBirthProfiles().data?.find((p) => p.id === id);
  const birth = profile && {
    ...profile,
    birthTime: profile.timeUnknown ? null : profile.birthTime,
  };
  return (
    <KundliPage
      name={kundli.data?.name ?? profile?.name ?? t('kundli.title')}
      birth={birth}
      kundli={kundli.data}
      initialSection={initialSection}
      refreshing={kundli.isRefetching}
      onRefresh={() => void kundli.refetch()}
      placeholder={
        kundli.isError ? (
          <ErrorState
            message={errorMessage(kundli.error, t)}
            onRetry={() => void kundli.refetch()}
          />
        ) : (
          <LoadingState label={t('kundli.calculating')} />
        )
      }
    />
  );
}

function PreviewKundli({ initialSection }: { initialSection?: KundliSection }) {
  const { t } = useTranslation();
  const preview = useLastKundliPreview().data;
  if (!preview) {
    return (
      <Screen header={<NavyHeader title={t('kundli.title')} />} scroll={false} edges={[]}>
        <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />
      </Screen>
    );
  }
  return (
    <KundliPage
      name={preview.name}
      birth={preview.birth}
      kundli={preview}
      initialSection={initialSection}
    />
  );
}
