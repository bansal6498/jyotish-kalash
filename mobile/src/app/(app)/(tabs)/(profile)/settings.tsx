import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Header } from '@/components/Header';
import { LanguageOption } from '@/components/LanguageOption';
import { ListItem } from '@/components/ListItem';
import { Screen } from '@/components/Screen';
import { showToast } from '@/components/Toast';
import { useLanguage } from '@/components/useLanguage';
import { LANGUAGES, type Language } from '@/i18n';
import { usePreferences } from '@/stores/preferences';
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
    <Screen header={<Header title={t('nav.settings')} />}>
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
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.md },
  list: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
});
