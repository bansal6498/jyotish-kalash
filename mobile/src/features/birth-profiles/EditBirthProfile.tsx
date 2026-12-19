import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/Button';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { EmptyState, LoadingState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import { useBirthProfiles, useSaveBirthProfile } from '@/features/birth-profiles/api';
import { BirthProfileForm } from '@/features/birth-profiles/BirthProfileForm';
import { birthProfileToForm } from '@/features/birth-profiles/schema';
import { useConfirmDeleteBirthProfile } from '@/features/birth-profiles/useConfirmDeleteBirthProfile';

/**
 * Edit (or delete) a birth profile. Used from Profile › Birth details and from a saved Kundli.
 * `onDeleted` decides where to go afterwards (default: back).
 */
export function EditBirthProfile({
  id,
  onDeleted = () => router.back(),
}: {
  id: string;
  onDeleted?: () => void;
}) {
  const { t } = useTranslation();
  const list = useBirthProfiles();
  const save = useSaveBirthProfile(id);
  const remove = useConfirmDeleteBirthProfile();
  const profile = list.data?.find((p) => p.id === id);
  const header = <NavyHeader title={t('nav.editBirthProfile')} />;

  if (!profile) {
    return (
      <Screen edges={[]} headerOverlap={NAVY_HEADER_RADIUS} header={header} scroll={false}>
        {list.data ? (
          <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }

  return (
    <BirthProfileForm
      header={header}
      defaultValues={birthProfileToForm(profile)}
      submitLabel={t('common.save')}
      onSubmit={async (request) => {
        await save.mutateAsync(request);
        showToast(t('toast.saved'));
        router.back();
      }}
      extraActions={
        <Button
          title={t('common.delete')}
          variant="danger"
          loading={remove.isPending}
          onPress={() => remove.confirm(profile, onDeleted)}
        />
      }
    />
  );
}
