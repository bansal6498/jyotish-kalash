import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';
import { showToast } from '@/components/Toast';
import { useDeleteMatch } from '@/features/astrology/api';
import { errorMessage } from '@/lib/errors';
import { useFavouriteMatches } from '@/stores/favouriteMatches';

/** Asks first, then deletes a match from the history. */
export function useConfirmDeleteMatch() {
  const { t } = useTranslation();
  const remove = useDeleteMatch();
  const forgetFavourite = useFavouriteMatches((s) => s.remove);
  const confirm = (id: string, onDeleted?: () => void) =>
    Alert.alert(t('matching.delete'), t('matching.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          remove.mutate(id, {
            onSuccess: () => {
              forgetFavourite(id);
              showToast(t('matching.deleted'));
              onDeleted?.();
            },
            onError: (error) => showToast(errorMessage(error, t), 'error'),
          }),
      },
    ]);
  return { confirm, isPending: remove.isPending };
}
