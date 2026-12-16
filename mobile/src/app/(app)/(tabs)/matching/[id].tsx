import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { NAVY_HEADER_RADIUS, NavyHeader, NavyIconButton } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { MATCH_PREVIEW_ID, useLastMatchPreview, useMatch } from '@/features/astrology/api';
import { PdfButton } from '@/features/astrology/KundliHeader';
import { MatchResultView } from '@/features/astrology/matching/MatchResultView';
import { useMatchPdf } from '@/features/astrology/matching/useMatchPdf';
import { useConfirmDeleteMatch } from '@/features/astrology/useConfirmDeleteMatch';
import { errorMessage } from '@/lib/errors';

export default function MatchResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return id === MATCH_PREVIEW_ID ? <PreviewMatch /> : <SavedMatch id={id} />;
}

/** A guest's match: not saved, so no edit or delete. */
function PreviewMatch() {
  const { t } = useTranslation();
  const preview = useLastMatchPreview().data;
  const pdf = useMatchPdf(preview ?? undefined);
  const header = (
    <NavyHeader
      title={t('matching.resultTitle')}
      right={<PdfButton onPress={() => void pdf.download()} busy={pdf.busy} />}
    />
  );
  if (!preview) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
        <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />
      </Screen>
    );
  }
  return (
    <Screen header={header} edges={[]} headerOverlap={NAVY_HEADER_RADIUS}>
      <MatchResultView report={preview} />
    </Screen>
  );
}

function SavedMatch({ id }: { id: string }) {
  const { t } = useTranslation();
  const query = useMatch(id);
  const remove = useConfirmDeleteMatch();
  const pdf = useMatchPdf(query.data);
  const header = (
    <NavyHeader
      title={t('matching.resultTitle')}
      right={
        <View style={styles.actions}>
          <PdfButton onPress={() => void pdf.download()} busy={pdf.busy} />
          <NavyIconButton
            icon="create-outline"
            label={t('matching.edit')}
            onPress={() => router.push({ pathname: '/matching/edit/[id]', params: { id } })}
          />
          <NavyIconButton
            icon="trash-outline"
            tone="rose"
            label={t('matching.delete')}
            disabled={remove.isPending}
            onPress={() => remove.confirm(id, () => router.back())}
          />
        </View>
      }
    />
  );

  if (query.data === undefined) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
        {query.isError ? (
          <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }

  return (
    <Screen header={header} edges={[]} headerOverlap={NAVY_HEADER_RADIUS}>
      <MatchResultView report={query.data} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 10 },
});
