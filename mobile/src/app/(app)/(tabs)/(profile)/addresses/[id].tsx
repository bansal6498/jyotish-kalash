import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/Button';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { EmptyState, LoadingState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import { useAddresses, useDeleteAddress, useSaveAddress } from '@/features/addresses/api';
import { AddressForm } from '@/features/addresses/AddressForm';
import { addressToForm } from '@/features/addresses/schema';
import { errorMessage } from '@/lib/errors';
import { showAlert } from '@/lib/alert';

export default function EditAddressScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const list = useAddresses();
  const save = useSaveAddress(id);
  const remove = useDeleteAddress();
  const address = list.data?.find((a) => a.id === id);
  const header = <NavyHeader title={t('nav.editAddress')} />;

  if (!address) {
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

  const confirmDelete = () =>
    showAlert(t('address.deleteTitle'), t('address.deleteMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          remove.mutate(address.id, {
            onSuccess: () => {
              showToast(t('toast.deleted'));
              router.back();
            },
            onError: (error) => showToast(errorMessage(error, t), 'error'),
          }),
      },
    ]);

  return (
    <AddressForm
      header={header}
      defaultValues={addressToForm(address)}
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
