import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import { useMatchForEdit, useUpdateMatch } from '@/features/astrology/api';
import { MatchForm } from '@/features/astrology/MatchForm';
import { partyFromInput } from '@/features/astrology/matchingSchema';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { errorMessage } from '@/lib/errors';

/** Change the birth details of a saved match; it is calculated again and keeps its place. */
export default function EditMatchScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const match = useMatchForEdit(id);
  const profiles = useBirthProfiles();
  const update = useUpdateMatch(id);
  const header = <NavyHeader title={t('matching.edit')} subtitle={t('matching.formSubtitle')} />;

  const profilesReady = profiles.data !== undefined || profiles.isError;
  if (match.data === undefined || !profilesReady) {
    return (
      <Screen header={header} headerOverlap={NAVY_HEADER_RADIUS} edges={[]} scroll={false}>
        {match.isError ? (
          <ErrorState message={errorMessage(match.error, t)} onRetry={() => void match.refetch()} />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }
  const list = profiles.data ?? [];
  return (
    <MatchForm
      header={header}
      profiles={list}
      defaultValues={{
        boy: partyFromInput('boy', match.data.boy, list),
        girl: partyFromInput('girl', match.data.girl, list),
      }}
      submitLabel={t('matching.update')}
      onSubmit={async (request) => {
        await update.mutateAsync(request);
        showToast(t('matching.updated'));
        router.back();
      }}
    />
  );
}
