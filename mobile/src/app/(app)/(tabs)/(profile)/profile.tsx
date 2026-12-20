import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { LanguageToggle } from '@/components/LanguageToggle';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { ListItem } from '@/components/ListItem';
import { Screen } from '@/components/Screen';
import { formatIndianMobile } from '@/features/auth/phoneNumber';
import { useMe } from '@/features/me/api';
import { useUnreadCount } from '@/features/notifications/api';
import { usePreferences } from '@/stores/preferences';
import { useSignedIn } from '@/stores/session';
import { colors, radius, spacing } from '@/theme';

export default function ProfileTab() {
  const { t } = useTranslation();
  const me = useMe();
  const signedIn = useSignedIn();
  const unread = useUnreadCount().data ?? 0;
  // Leaving guest mode shows the phone number screen.
  const logIn = usePreferences((s) => s.setGuest);

  return (
    <Screen
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      header={<NavyHeader title={t('nav.profile')} back right={<LanguageToggle />} />}
      refreshing={me.isRefetching}
      onRefresh={() => void me.refetch()}
    >
      {signedIn ? (
        <View style={styles.userCard}>
          <AppText variant="title">{me.data?.name ?? t('profile.noName')}</AppText>
          {me.data && (
            <AppText color="textMuted">{formatIndianMobile(me.data.phoneNumber)}</AppText>
          )}
        </View>
      ) : (
        <View style={styles.userCard}>
          <AppText variant="title">{t('guest.title')}</AppText>
          <AppText color="textMuted">{t('guest.body')}</AppText>
          <Button title={t('guest.logIn')} onPress={() => logIn(false)} />
        </View>
      )}

      <AppText variant="label" color="textMuted">
        {t('profileTab.manage')}
      </AppText>
      <View style={styles.list}>
        {signedIn && (
          <>
            <ListItem
              icon="create-outline"
              title={t('nav.editProfile')}
              onPress={() => router.push('/edit-profile')}
            />
            <ListItem
              icon="people-outline"
              title={t('nav.birthProfiles')}
              onPress={() => router.push('/birth-profiles')}
            />
            <ListItem
              icon="location-outline"
              title={t('nav.addresses')}
              onPress={() => router.push('/addresses')}
            />
            <ListItem
              icon="notifications-outline"
              title={t('notifications.title')}
              badge={unread > 0 ? String(unread) : undefined}
              onPress={() => router.push('/notifications')}
            />
            <ListItem
              icon="receipt-outline"
              title={t('nav.payments')}
              onPress={() => router.push('/payments')}
            />
            <ListItem
              icon="heart-outline"
              title={t('wishlist.title')}
              onPress={() => router.push('/wishlist')}
            />
            <ListItem
              icon="bag-handle-outline"
              title={t('shop.orders.title')}
              onPress={() => router.navigate('/shop/orders')}
            />
            <ListItem
              icon="videocam-outline"
              title={t('consult.myTitle')}
              onPress={() => router.navigate('/consult/my')}
            />
            <ListItem
              icon="flame-outline"
              title={t('pooja.my.title')}
              onPress={() => router.navigate('/pooja/bookings')}
            />
          </>
        )}
        <ListItem
          icon="settings-outline"
          title={t('nav.settings')}
          onPress={() => router.push('/settings')}
        />
        <ListItem
          icon="help-buoy-outline"
          title={t('nav.help')}
          onPress={() => router.push('/help')}
        />
        <ListItem
          icon="information-circle-outline"
          title={t('nav.about')}
          onPress={() => router.push('/about')}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  userCard: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
  },
  list: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    gap: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
});
