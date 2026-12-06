import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { NavyHeader } from '@/components/NavyHeader';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { EmptyState } from '@/components/StateViews';
import { BOOKING_SCOPES, useMyBookings, type BookingScope } from '@/features/consultations/api';
import { BookingCard } from '@/features/consultations/ui';
import { useNow } from '@/lib/useNow';

export default function MyConsultationsScreen() {
  const { t } = useTranslation();
  const [scope, setScope] = useState<BookingScope>('upcoming');
  const query = useMyBookings(scope);
  const now = useNow();

  return (
    <Screen scroll={false} edges={[]} header={<NavyHeader title={t('consult.myTitle')} />}>
      <View style={styles.tabs}>
        <SegmentedTabs
          options={BOOKING_SCOPES.map((s) => ({ value: s, label: t(`consult.scope.${s}`) }))}
          value={scope}
          onChange={setScope}
          accessibilityLabel={t('consult.myTitle')}
        />
      </View>
      <ResourceList
        query={query}
        gap={12}
        contentContainerStyle={styles.list}
        empty={
          <EmptyState
            icon="calendar-clear-outline"
            title={t(`consult.empty.${scope}`)}
            actionLabel={scope === 'upcoming' ? t('consult.bookNow') : undefined}
            onAction={() => router.navigate('/consult')}
          />
        }
        renderItem={(b) => (
          <BookingCard
            booking={b}
            now={now}
            onPress={() => router.push({ pathname: '/consult/[id]', params: { id: b.id } })}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: 20, paddingTop: 16 },
  list: { padding: 20, paddingBottom: 28 },
});
