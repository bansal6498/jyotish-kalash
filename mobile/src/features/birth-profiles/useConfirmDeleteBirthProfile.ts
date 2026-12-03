import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { showToast } from '@/components/Toast';
import { useDeleteBirthProfile, type BirthProfile } from '@/features/birth-profiles/api';
import { errorMessage } from '@/lib/errors';

/** Asks first, then deletes a birth profile (and with it the saved Kundli). */
export function useConfirmDeleteBirthProfile() {
  const { t } = useTranslation();
  const remove = useDeleteBirthProfile();
  const confirm = (profile: Pick<BirthProfile, 'id' | 'name'>, onDeleted?: () => void) =>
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
                onDeleted?.();
              },
              onError: (error) => showToast(errorMessage(error, t), 'error'),
            }),
        },
      ],
    );
  return { confirm, isPending: remove.isPending };
}
