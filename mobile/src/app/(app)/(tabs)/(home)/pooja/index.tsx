import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { NavyHeader, NavyIconButton } from '@/components/NavyHeader';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { usePoojas } from '@/features/pooja/api';
import { PoojaCard } from '@/features/pooja/ui';
import { useSignedIn } from '@/stores/session';

export default function PoojaListScreen() {
  const { t } = useTranslation();
  const query = usePoojas();
  const signedIn = useSignedIn();
  return (
    <Screen
      scroll={false}
      edges={[]}
      header={
        <NavyHeader
          title={t('pooja.title')}
          subtitle={t('pooja.subtitle')}
          right={
            signedIn ? (
              <NavyIconButton
                icon="receipt-outline"
                label={t('pooja.my.title')}
                onPress={() => router.push('/pooja/bookings')}
              />
            ) : undefined
          }
        />
      }
    >
      <ResourceList
        query={query}
        gap={12}
        contentContainerStyle={styles.list}
        empty={<EmptyState icon="flame-outline" title={t('pooja.empty')} />}
        renderItem={(p) => (
          <PoojaCard
            pooja={p}
            onPress={() => router.push({ pathname: '/pooja/[id]', params: { id: p.id } })}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, paddingBottom: 28 },
});
