import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { Button } from '@/components/Button';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { EmptyState, LoadingState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import {
  useBirthProfiles,
  useDeleteBirthProfile,
  useSaveBirthProfile,
} from '@/features/birth-profiles/api';
import { BirthProfileForm } from '@/features/birth-profiles/BirthProfileForm';
import { birthProfileToForm } from '@/features/birth-profiles/schema';
import { errorMessage } from '@/lib/errors';

export default function EditBirthProfileScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const list = useBirthProfiles();
  const save = useSaveBirthProfile(id);
  const remove = useDeleteBirthProfile();
  const profile = list.data?.find((p) => p.id === id);
  const header = <Header title={t('nav.editBirthProfile')} />;

  if (!profile) {
    return (
      <Screen header={header} scroll={false}>
        {list.data ? (
          <EmptyState icon="alert-circle-outline" title={t('errors.notFound')} />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }

  const confirmDelete = () =>
    Alert.alert(
      t('birthProfile.deleteTitle'),
      t('birthProfile.deleteMessage', { name: profile.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () =>
            remove.mutate(profile.id, {
              onSuccess: () => {
                showToast(t('toast.deleted'));
                router.back();
              },
              onError: (error) => showToast(errorMessage(error, t), 'error'),
            }),
        },
      ],
    );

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
          onPress={confirmDelete}
        />
      }
    />
  );
}
