import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { NavyIconButton } from '@/components/NavyHeader';
import { formatDateTime } from '@/features/consultations/format';
import {
  notificationText,
  useUnreadCount,
  type AppNotification,
  type NotificationCategory,
} from '@/features/notifications/api';
import { useSignedIn } from '@/stores/session';
import { colors, radius } from '@/theme';

const CATEGORY_ICONS: Record<
  NotificationCategory,
  'calendar-outline' | 'card-outline' | 'megaphone-outline' | 'gift-outline'
> = {
  consultation: 'calendar-outline',
  payment: 'card-outline',
  updates: 'megaphone-outline',
  marketing: 'gift-outline',
};

/** Bell for the Home header with the unread count; opens the inbox. Signed-in users only. */
export function NotificationBell() {
  const { t } = useTranslation();
  const signedIn = useSignedIn();
  const unread = useUnreadCount().data ?? 0;
  if (!signedIn) return null;
  return (
    <View>
      <NavyIconButton
        icon="notifications-outline"
        label={
          unread > 0 ? t('notifications.openUnread', { count: unread }) : t('notifications.open')
        }
        onPress={() => router.push('/notifications')}
      />
      {unread > 0 && (
        <View pointerEvents="none" style={styles.badge}>
          <AppText variant="caption" weight="bold" color="primary" style={styles.badgeText}>
            {unread > 9 ? '9+' : String(unread)}
          </AppText>
        </View>
      )}
    </View>
  );
}

/** One inbox entry; unread ones are marked with a gold dot. */
export function NotificationCard({
  notification,
  language,
  onPress,
}: {
  notification: AppNotification;
  language: string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { title, body } = notificationText(notification, language);
  const unread = notification.readAt === null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `${t('notifications.unread')}: ${title}` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.card, unread && styles.cardUnread, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Ionicons name={CATEGORY_ICONS[notification.category]} size={20} color={colors.primary} />
      </View>
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <AppText variant="body" weight={unread ? 'bold' : 'medium'} style={styles.title}>
            {title}
          </AppText>
          {unread && <View style={styles.dot} />}
        </View>
        <AppText variant="caption" color="textMuted">
          {body}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {formatDateTime(notification.sentAt, language)}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 11, lineHeight: 14 },
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  cardUnread: { borderColor: colors.gold, backgroundColor: colors.goldWash },
  pressed: { opacity: 0.85 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  text: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.gold },
});
