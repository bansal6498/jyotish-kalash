import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { LoadingState } from '@/components/StateViews';
import { useCreateMatch } from '@/features/astrology/api';
import { MatchForm } from '@/features/astrology/MatchForm';
import { defaultMatchForm } from '@/features/astrology/matchingSchema';
import { useBirthProfiles } from '@/features/birth-profiles/api';

export default function NewMatchScreen() {
  const { t } = useTranslation();
  const profiles = useBirthProfiles();
  const create = useCreateMatch();
  const header = <Header title={t('matching.newMatch')} />;
  if (profiles.data === undefined && !profiles.isError) {
    return (
      <Screen header={header} scroll={false}>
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
        const report = await create.mutateAsync(request);
        router.replace({ pathname: '/matching/[id]', params: { id: report.id } });
      }}
    />
  );
}
