import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { NavyHeader } from '@/components/NavyHeader';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { useMyBookings } from '@/features/pooja/api';
import { BookingCard } from '@/features/pooja/ui';

export default function MyPoojasScreen() {
  const { t } = useTranslation();
  const query = useMyBookings();
  return (
    <Screen scroll={false} edges={[]} header={<NavyHeader title={t('pooja.my.title')} />}>
      <ResourceList
        query={query}
        gap={12}
        contentContainerStyle={styles.list}
        empty={
          <EmptyState
            icon="flame-outline"
            title={t('pooja.my.empty')}
            actionLabel={t('pooja.my.browse')}
            onAction={() => router.navigate('/pooja')}
          />
        }
        renderItem={(b) => (
          <BookingCard
            booking={b}
            onPress={() => router.push({ pathname: '/pooja/bookings/[id]', params: { id: b.id } })}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, paddingBottom: 28 },
});
