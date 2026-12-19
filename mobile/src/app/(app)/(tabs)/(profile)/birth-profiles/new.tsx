import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NavyHeader } from '@/components/NavyHeader';
import { showToast } from '@/components/Toast';
import { useSaveBirthProfile } from '@/features/birth-profiles/api';
import { BirthProfileForm } from '@/features/birth-profiles/BirthProfileForm';
import { emptyBirthProfileForm } from '@/features/birth-profiles/schema';

export default function NewBirthProfileScreen() {
  const { t } = useTranslation();
  const save = useSaveBirthProfile(undefined);
  return (
    <BirthProfileForm
      header={<NavyHeader title={t('nav.addBirthProfile')} />}
      defaultValues={emptyBirthProfileForm()}
      submitLabel={t('common.save')}
      onSubmit={async (request) => {
        await save.mutateAsync(request);
        showToast(t('toast.saved'));
        router.back();
      }}
    />
  );
}
