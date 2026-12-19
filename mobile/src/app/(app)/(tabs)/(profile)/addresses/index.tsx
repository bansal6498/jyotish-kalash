import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NAVY_HEADER_RADIUS, NavyHeader, NavyIconButton } from '@/components/NavyHeader';
import { ListItem } from '@/components/ListItem';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { MAX_ADDRESSES, useAddresses } from '@/features/addresses/api';
import { stateCodeFromName } from '@/features/addresses/indianStates';

export default function AddressesScreen() {
  const { t } = useTranslation();
  const query = useAddresses();
  const atLimit = (query.data?.length ?? 0) >= MAX_ADDRESSES;
  const add = () => router.push('/addresses/new');

  const stateLabel = (name: string) => {
    const code = stateCodeFromName(name);
    return code ? t(`states.${code}`) : name;
  };

  return (
    <Screen
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      scroll={false}
      header={
        <NavyHeader
          title={t('nav.addresses')}
          right={
            <NavyIconButton
              icon="add"
              label={t('nav.addAddress')}
              onPress={add}
              disabled={atLimit}
            />
          }
        />
      }
    >
      <ResourceList
        query={query}
        footerNote={atLimit ? t('address.limitReached', { max: MAX_ADDRESSES }) : undefined}
        empty={
          <EmptyState
            icon="location-outline"
            title={t('address.empty')}
            body={t('address.emptyHint')}
            actionLabel={t('nav.addAddress')}
            onAction={add}
          />
        }
        renderItem={(a) => (
          <ListItem
            icon="home-outline"
            title={a.name}
            subtitle={[a.line1, a.line2, a.city, `${stateLabel(a.state)} ${a.pincode}`]
              .filter(Boolean)
              .join(', ')}
            badge={a.isDefault ? t('address.defaultBadge') : undefined}
            onPress={() => router.push({ pathname: '/addresses/[id]', params: { id: a.id } })}
          />
        )}
      />
    </Screen>
  );
}
