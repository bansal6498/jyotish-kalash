import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { LanguageOption } from '@/components/LanguageOption';
import { Screen } from '@/components/Screen';
import { useLanguage } from '@/components/useLanguage';
import i18n, { LANGUAGES, type Language } from '@/i18n';
import { usePreferences } from '@/stores/preferences';
import { spacing } from '@/theme';

export default function LanguageScreen() {
  const { t } = useTranslation();
  const setLanguage = usePreferences((s) => s.setLanguage);
  const [selected, setSelected] = useState<Language>(useLanguage());

  const preview = (language: Language) => {
    setSelected(language);
    void i18n.changeLanguage(language); // show the screen in the chosen language right away
  };

  return (
    <Screen footer={<Button title={t('common.continue')} onPress={() => setLanguage(selected)} />}>
      <View style={styles.hero}>
        <Image
          source={require('../../../assets/icon.png')}
          style={styles.logo}
          accessibilityIgnoresInvertColors
        />
        <AppText variant="display" color="primary" align="center">
          {t('common.appName')}
        </AppText>
      </View>
      <AppText variant="title">{t('language.title')}</AppText>
      <AppText color="textMuted">{t('language.subtitle')}</AppText>
      <View style={styles.options} accessibilityRole="radiogroup">
        {LANGUAGES.map((language) => (
          <LanguageOption
            key={language}
            language={language}
            label={t(`language.${language}`)}
            selected={selected === language}
            onPress={() => preview(language)}
          />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  logo: { width: 96, height: 96, borderRadius: 24 },
  options: { gap: spacing.md },
});
