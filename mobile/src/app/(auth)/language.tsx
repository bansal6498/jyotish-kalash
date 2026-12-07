import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/Button';
import { LanguageOption } from '@/components/LanguageOption';
import { useLanguage } from '@/components/useLanguage';
import { AuthScreen } from '@/features/auth/AuthScreen';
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
    <AuthScreen emblemSize={112} title={t('language.title')} subtitle={t('language.subtitle')}>
      <View style={styles.options} accessibilityRole="radiogroup">
        {LANGUAGES.map((language) => (
          <LanguageOption
            key={language}
            language={language}
            label={t(`language.${language}`)}
            hint={t(`language.${language}Hint`)}
            selected={selected === language}
            onPress={() => preview(language)}
          />
        ))}
      </View>
      <Button title={t('common.continue')} variant="gold" onPress={() => setLanguage(selected)} />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  options: { gap: spacing.md },
});
