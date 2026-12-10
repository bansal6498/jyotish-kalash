import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { useLanguage } from '@/components/useLanguage';
import { NavyHeader, NavyIconButton } from '@/components/NavyHeader';
import { ResourceList } from '@/components/ResourceList';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/StateViews';
import { showToast } from '@/components/Toast';
import {
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  useUnreadCount,
  type AppNotification,
} from '@/features/notifications/api';
import { notificationTarget } from '@/features/notifications/targets';
import { NotificationCard } from '@/features/notifications/ui';
import { errorMessage } from '@/lib/errors';

export default function NotificationsScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const query = useNotifications();
  const unread = useUnreadCount().data ?? 0;
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();

  const open = (n: AppNotification) => {
    if (n.readAt === null) markRead.mutate(n.id);
    const href = notificationTarget(n.path);
    if (href) router.push(href);
  };

  return (
    <Screen
      scroll={false}
      edges={[]}
      header={
        <NavyHeader
          title={t('notifications.title')}
          right={
            unread > 0 ? (
              <NavyIconButton
                icon="checkmark-done-outline"
                label={t('notifications.markAllRead')}
                disabled={markAllRead.isPending}
                onPress={() =>
                  markAllRead.mutate(undefined, {
                    onError: (error) => showToast(errorMessage(error, t), 'error'),
                  })
                }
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
        empty={
          <EmptyState
            icon="notifications-outline"
            title={t('notifications.empty')}
            body={t('notifications.emptyHint')}
          />
        }
        renderItem={(n) => (
          <NotificationCard notification={n} language={language} onPress={() => open(n)} />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, paddingBottom: 28 },
});
