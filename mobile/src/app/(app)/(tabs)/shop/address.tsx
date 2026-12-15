import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Header } from '@/components/Header';
import { showToast } from '@/components/Toast';
import { useSaveAddress } from '@/features/addresses/api';
import { AddressForm } from '@/features/addresses/AddressForm';
import { emptyAddressForm } from '@/features/addresses/schema';
import { localDigits } from '@/features/auth/phoneNumber';
import { useMe } from '@/features/me/api';

// New address from checkout, kept in the shop tab so Back returns to checkout.
export default function ShopNewAddressScreen() {
  const { t } = useTranslation();
  const save = useSaveAddress(undefined);
  const me = useMe();
  return (
    <AddressForm
      header={<Header title={t('nav.addAddress')} />}
      defaultValues={emptyAddressForm({
        name: me.data?.name ?? '',
        phone: me.data ? localDigits(me.data.phoneNumber) : '',
      })}
      submitLabel={t('common.save')}
      onSubmit={async (request) => {
        await save.mutateAsync(request);
        showToast(t('toast.saved'));
        router.back();
      }}
    />
  );
}
