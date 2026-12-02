import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Header } from '@/components/Header';
import { ListItem } from '@/components/ListItem';
import { Screen } from '@/components/Screen';
import { formatIndianMobile } from '@/features/auth/phoneNumber';
import { useMe } from '@/features/me/api';
import { colors, radius, spacing } from '@/theme';

export default function ProfileTab() {
  const { t } = useTranslation();
  const me = useMe();

  return (
    <Screen
      edges={['top']}
      header={<Header title={t('nav.profile')} back={false} />}
      refreshing={me.isRefetching}
      onRefresh={() => void me.refetch()}
    >
      <View style={styles.userCard}>
        <AppText variant="title">{me.data?.name ?? t('profile.noName')}</AppText>
        {me.data && <AppText color="textMuted">{formatIndianMobile(me.data.phoneNumber)}</AppText>}
      </View>

      <AppText variant="label" color="textMuted">
        {t('profileTab.manage')}
      </AppText>
      <View style={styles.list}>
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
