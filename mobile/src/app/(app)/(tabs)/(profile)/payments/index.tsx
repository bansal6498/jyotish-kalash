import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { NavyHeader } from '@/components/NavyHeader';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { useMyPayments } from '@/features/payments/api';
import { PaymentCard } from '@/features/payments/ui';

export default function PaymentsScreen() {
  const { t } = useTranslation();
  const query = useMyPayments();

  return (
    <Screen scroll={false} edges={[]} header={<NavyHeader title={t('payments.title')} />}>
      <ResourceList
        query={query}
        gap={12}
        contentContainerStyle={styles.list}
        empty={
          <EmptyState
            icon="receipt-outline"
            title={t('payments.empty')}
            body={t('payments.emptyHint')}
          />
        }
        renderItem={(p) => (
          <PaymentCard
            payment={p}
            onPress={() => router.push({ pathname: '/payments/[id]', params: { id: p.id } })}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, paddingBottom: 28 },
});
