import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { NavyHeader } from '@/components/NavyHeader';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { useMyOrders } from '@/features/shop/api';
import { OrderCard } from '@/features/shop/ui';

export default function MyOrdersScreen() {
  const { t } = useTranslation();
  const query = useMyOrders();
  return (
    <Screen scroll={false} edges={[]} header={<NavyHeader title={t('shop.orders.title')} />}>
      <ResourceList
        query={query}
        gap={12}
        contentContainerStyle={styles.list}
        empty={
          <EmptyState
            icon="receipt-outline"
            title={t('shop.orders.empty')}
            actionLabel={t('shop.cart.browse')}
            onAction={() => router.navigate('/shop/products')}
          />
        }
        renderItem={(o) => (
          <OrderCard
            order={o}
            onPress={() => router.push({ pathname: '/shop/orders/[id]', params: { id: o.id } })}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, paddingBottom: 28 },
});
