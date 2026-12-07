import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { LoadingState } from '@/components/StateViews';
import { MATCH_PREVIEW_ID, useCreateMatch, useMatchPreview } from '@/features/astrology/api';
import { MatchForm } from '@/features/astrology/MatchForm';
import { defaultMatchForm } from '@/features/astrology/matchingSchema';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { useSignedIn } from '@/stores/session';

export default function NewMatchScreen() {
  const { t } = useTranslation();
  const signedIn = useSignedIn();
  const profiles = useBirthProfiles();
  const create = useCreateMatch();
  const preview = useMatchPreview();
  const header = (
    <NavyHeader title={t('matching.newMatch')} subtitle={t('matching.formSubtitle')} />
  );
  if (signedIn && profiles.data === undefined && !profiles.isError) {
    return (
      <Screen header={header} headerOverlap={NAVY_HEADER_RADIUS} edges={[]} scroll={false}>
        <LoadingState />
      </Screen>
    );
  }
  const list = profiles.data ?? [];
  return (
    <MatchForm
      header={header}
      profiles={list}
      defaultValues={defaultMatchForm(list)}
      submitLabel={t('matching.match')}
      onSubmit={async (request) => {
        if (!signedIn) {
          // Guests: calculated but not saved.
          await preview.mutateAsync(request);
          router.replace({ pathname: '/matching/[id]', params: { id: MATCH_PREVIEW_ID } });
          return;
        }
        const report = await create.mutateAsync(request);
        router.replace({ pathname: '/matching/[id]', params: { id: report.id } });
      }}
    />
  );
}
