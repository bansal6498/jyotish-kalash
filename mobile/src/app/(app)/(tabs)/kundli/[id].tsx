import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { NavyHeader, NavyIconButton } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { KUNDLI_PREVIEW_ID, useKundli, useLastKundliPreview } from '@/features/astrology/api';
import { KundliFacts } from '@/features/astrology/KundliSections';
import { KUNDLI_SECTIONS, KundliView, type KundliSection } from '@/features/astrology/KundliView';
import type { BirthInput } from '@/features/astrology/types';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { useConfirmDeleteBirthProfile } from '@/features/birth-profiles/useConfirmDeleteBirthProfile';
import { formatDisplayDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';

/** A saved birth profile's Kundli, or the last unsaved one (id = KUNDLI_PREVIEW_ID). */
export default function KundliScreen() {
  const { id, section } = useLocalSearchParams<{ id: string; section?: string }>();
  // Home links straight to a section (Planets, Dasha, Manglik).
  const initialSection = KUNDLI_SECTIONS.find((s) => s === section);
  return id === KUNDLI_PREVIEW_ID ? (
    <PreviewKundli />
  ) : (
    <SavedKundli id={id} initialSection={initialSection} />
  );
}

/** "4 December 1990 · New Delhi" under the name. */
function useBirthLine(birth: BirthInput | undefined): string | undefined {
  const { i18n } = useTranslation();
  if (!birth) return undefined;
  return `${formatDisplayDate(birth.birthDate, i18n.language)} · ${birth.placeName.split(',')[0] ?? ''}`;
}

function SavedKundli({ id, initialSection }: { id: string; initialSection?: KundliSection }) {
  const { t } = useTranslation();
  const kundli = useKundli(id);
  const profile = useBirthProfiles().data?.find((p) => p.id === id);
  const birth = profile && {
    ...profile,
    birthTime: profile.timeUnknown ? null : profile.birthTime,
  };
  const remove = useConfirmDeleteBirthProfile();
  const name = kundli.data?.name ?? t('kundli.title');
  const birthLine = useBirthLine(birth);
  const header = (
    <NavyHeader
      title={name}
      subtitle={birthLine}
      right={
        <View style={styles.actions}>
          <NavyIconButton
            icon="create-outline"
            label={t('kundli.editNamed', { name })}
            onPress={() => router.push({ pathname: '/kundli/edit/[id]', params: { id } })}
          />
          <NavyIconButton
            icon="trash-outline"
            tone="rose"
            label={t('kundli.deleteNamed', { name })}
            disabled={remove.isPending}
            onPress={() => remove.confirm({ id, name }, () => router.back())}
          />
        </View>
      }
    >
      {kundli.data && <KundliFacts chart={kundli.data.chart} />}
    </NavyHeader>
  );

  if (kundli.data === undefined) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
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
      edges={[]}
      refreshing={kundli.isRefetching}
      onRefresh={() => void kundli.refetch()}
    >
      <KundliView kundli={kundli.data} birth={birth} initialSection={initialSection} />
    </Screen>
  );
}

function PreviewKundli() {
  const { t } = useTranslation();
  const preview = useLastKundliPreview().data;
  const birthLine = useBirthLine(preview?.birth);
  if (!preview) {
    return (
      <Screen header={<NavyHeader title={t('kundli.title')} />} scroll={false} edges={[]}>
        <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />
      </Screen>
    );
  }
  return (
    <Screen
      edges={[]}
      header={
        <NavyHeader title={preview.name} subtitle={birthLine}>
          <KundliFacts chart={preview.chart} />
        </NavyHeader>
      }
    >
      <KundliView kundli={preview} birth={preview.birth} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 8 },
});
