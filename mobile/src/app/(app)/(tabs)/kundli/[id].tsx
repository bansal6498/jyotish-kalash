import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { KUNDLI_PREVIEW_ID, useKundli, useLastKundliPreview } from '@/features/astrology/api';
import { KundliView } from '@/features/astrology/KundliView';
import { errorMessage } from '@/lib/errors';

/** A saved birth profile's Kundli, or the last unsaved one (id = KUNDLI_PREVIEW_ID). */
export default function KundliScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return id === KUNDLI_PREVIEW_ID ? <PreviewKundli /> : <SavedKundli id={id} />;
}

function SavedKundli({ id }: { id: string }) {
  const { t } = useTranslation();
  const kundli = useKundli(id);
  const header = <Header title={kundli.data?.name ?? t('kundli.title')} />;

  if (kundli.data === undefined) {
    return (
      <Screen header={header} scroll={false}>
        {kundli.isError ? (
          <ErrorState
            message={errorMessage(kundli.error, t)}
            onRetry={() => void kundli.refetch()}
          />
        ) : (
          <LoadingState label={t('kundli.calculating')} />
        )}
      </Screen>
    );
  }
  return (
    <Screen
      header={header}
      refreshing={kundli.isRefetching}
      onRefresh={() => void kundli.refetch()}
    >
      <KundliView kundli={kundli.data} />
    </Screen>
  );
}

function PreviewKundli() {
  const { t } = useTranslation();
  const preview = useLastKundliPreview().data;
  if (!preview) {
    return (
      <Screen header={<Header title={t('kundli.title')} />} scroll={false}>
        <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />
      </Screen>
    );
  }
  return (
    <Screen header={<Header title={preview.name} />}>
      <KundliView kundli={preview} />
    </Screen>
  );
}
