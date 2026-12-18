import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { ChipTabs } from '@/components/ChipTabs';
import { NavyHeader } from '@/components/NavyHeader';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { BookingCard as ConsultationCard } from '@/features/consultations/ui';
import { ORDER_FILTERS, useAllOrders, type OrderFilter } from '@/features/orders/api';
import { BookingCard as PoojaCard } from '@/features/pooja/ui';
import { OrderCard } from '@/features/shop/ui';
import { useNow } from '@/lib/useNow';

export default function MyOrdersScreen() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<OrderFilter>('all');
  const query = useAllOrders(filter);
  const now = useNow();

  const browse =
    filter === 'consultations'
      ? { label: t('consult.bookNow'), go: () => router.navigate('/consult') }
      : filter === 'poojas'
        ? { label: t('pooja.my.browse'), go: () => router.navigate('/pooja') }
        : { label: t('shop.cart.browse'), go: () => router.navigate('/shop/products') };

  return (
    <Screen scroll={false} edges={[]} header={<NavyHeader title={t('shop.orders.title')} />}>
      <View style={styles.tabs}>
        <ChipTabs
          tabs={ORDER_FILTERS.map((f) => ({ value: f, label: t(`shop.orders.filter.${f}`) }))}
          value={filter}
          onChange={setFilter}
        />
      </View>
      <ResourceList
        query={query}
        gap={12}
        contentContainerStyle={styles.list}
        empty={
          <EmptyState
            icon="receipt-outline"
            title={t('shop.orders.empty')}
            actionLabel={browse.label}
            onAction={browse.go}
          />
        }
        renderItem={(e) => {
          switch (e.kind) {
            case 'consultation':
              return (
                <ConsultationCard
                  booking={e.booking}
                  now={now}
                  onPress={() =>
                    router.push({ pathname: '/consult/[id]', params: { id: e.booking.id } })
                  }
                />
              );
            case 'pooja':
              return (
                <PoojaCard
                  booking={e.booking}
                  onPress={() =>
                    router.push({ pathname: '/pooja/bookings/[id]', params: { id: e.booking.id } })
                  }
                />
              );
            case 'shop':
              return (
                <OrderCard
                  order={e.order}
                  onPress={() =>
                    router.push({ pathname: '/shop/orders/[id]', params: { id: e.order.id } })
                  }
                />
              );
          }
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  list: { padding: 20, paddingBottom: 28 },
});
