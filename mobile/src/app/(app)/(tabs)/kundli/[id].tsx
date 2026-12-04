import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Header } from '@/components/Header';
import { IconButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { KUNDLI_PREVIEW_ID, useKundli, useLastKundliPreview } from '@/features/astrology/api';
import { KUNDLI_SECTIONS, KundliView, type KundliSection } from '@/features/astrology/KundliView';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { useConfirmDeleteBirthProfile } from '@/features/birth-profiles/useConfirmDeleteBirthProfile';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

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
  const header = (
    <Header
      title={name}
      right={
        <View style={styles.actions}>
          <IconButton
            icon="create-outline"
            label={t('kundli.editNamed', { name })}
            onPress={() => router.push({ pathname: '/kundli/edit/[id]', params: { id } })}
          />
          <IconButton
            icon="trash-outline"
            color={colors.error}
            label={t('kundli.deleteNamed', { name })}
            disabled={remove.isPending}
            onPress={() => remove.confirm({ id, name }, () => router.back())}
          />
        </View>
      }
    />
  );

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
      <KundliView kundli={kundli.data} birth={birth} initialSection={initialSection} />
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
      <KundliView kundli={preview} birth={preview.birth} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row' },
});
