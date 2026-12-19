import { useTranslation } from 'react-i18next';
import { router } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { LanguageOption } from '@/components/LanguageOption';
import { ListItem } from '@/components/ListItem';
import { Screen } from '@/components/Screen';
import { SwitchRow } from '@/components/SwitchRow';
import { showToast } from '@/components/Toast';
import { useLanguage } from '@/components/useLanguage';
import {
  NOTIFICATION_CATEGORIES,
  useNotificationSettings,
  useSaveNotificationSettings,
  type NotificationCategory,
} from '@/features/notifications/api';
import { pushSupported } from '@/features/notifications/push';
import { LANGUAGES, type Language } from '@/i18n';
import { errorMessage } from '@/lib/errors';
import { usePreferences } from '@/stores/preferences';
import { usePush } from '@/stores/push';
import { useSession, useSignedIn } from '@/stores/session';
import { colors, radius, spacing } from '@/theme';
import { showAlert } from '@/lib/alert';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const setLanguage = usePreferences((s) => s.setLanguage);
  const signOut = useSession((s) => s.signOut);
  const signedIn = useSignedIn();

  const changeLanguage = (next: Language) => {
    if (next === language) return;
    setLanguage(next); // (app)/_layout saves it to the profile
    showToast(t('toast.languageSaved'));
  };

  const confirmLogout = () =>
    showAlert(t('settings.logoutTitle'), t('settings.logoutMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settings.logout'), style: 'destructive', onPress: () => void signOut() },
    ]);

  return (
    <Screen
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      header={<NavyHeader title={t('nav.settings')} />}
    >
      <AppText variant="label" color="textMuted">
        {t('settings.language')}
      </AppText>
      <View style={styles.group} accessibilityRole="radiogroup">
        {LANGUAGES.map((l) => (
          <LanguageOption
            key={l}
            language={l}
            label={t(`language.${l}`)}
            hint={t(`language.${l}Hint`)}
            selected={l === language}
            onPress={() => changeLanguage(l)}
          />
        ))}
      </View>

      {signedIn && <NotificationSettings />}

      {signedIn && (
        <>
          <AppText variant="label" color="textMuted">
            {t('settings.account')}
          </AppText>
          <View style={styles.list}>
            <ListItem
              icon="log-out-outline"
              title={t('settings.logout')}
              destructive
              onPress={confirmLogout}
            />
            <ListItem
              icon="trash-outline"
              title={t('settings.deleteAccount')}
              subtitle={t('settings.deleteAccountHint')}
              destructive
              onPress={() => router.push('/delete-account')}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

/** Whether this phone shows notifications, and which kinds the user wants. */
function NotificationSettings() {
  const { t } = useTranslation();
  const settings = useNotificationSettings();
  const save = useSaveNotificationSettings();
  const granted = usePush((s) => s.granted);
  const requestPush = usePush((s) => s.request);
  const setPushPrompted = usePreferences((s) => s.setPushPrompted);

  const turnOn = async () => {
    setPushPrompted(true);
    if (await requestPush()) return;
    // The system no longer shows its prompt (denied before): only the system settings can change it.
    showAlert(t('push.blockedTitle'), t('push.blockedMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('push.openSettings'), onPress: () => void Linking.openSettings() },
    ]);
  };

  const toggle = (category: NotificationCategory, value: boolean) => {
    if (!settings.data) return;
    save.mutate(
      { ...settings.data, [category]: value },
      { onError: (error) => showToast(errorMessage(error, t), 'error') },
    );
  };

  return (
    <>
      <AppText variant="label" color="textMuted">
        {t('settings.notifications')}
      </AppText>
      <View style={styles.list}>
        {pushSupported && granted === false && (
          <ListItem
            icon="notifications-off-outline"
            title={t('push.off')}
            subtitle={t('push.offHint')}
            onPress={() => void turnOn()}
          />
        )}
        {NOTIFICATION_CATEGORIES.map((category) => (
          <SwitchRow
            key={category}
            label={t(`notificationCategory.${category}`)}
            hint={t(`notificationCategory.${category}Hint`)}
            value={settings.data?.[category] ?? false}
            disabled={!settings.data}
            onValueChange={(value) => toggle(category, value)}
          />
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.md },
  list: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
});
