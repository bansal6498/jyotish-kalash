import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { useLanguage } from '@/components/useLanguage';
import { LANGUAGES, type Language } from '@/i18n';
import { usePreferences } from '@/stores/preferences';
import { colors, fontFamily, maxFontSizeMultiplier } from '@/theme';

// Each option is written in its own script, so it uses its own font regardless of the UI language.
const SHORT: Record<Language, string> = { hi: 'हिं', en: 'EN' };
const ORDER: readonly Language[] = [...LANGUAGES].sort((a) => (a === 'hi' ? -1 : 1));

/** Two-option Hindi / English switch for navy headers (saves the choice to the profile). */
export function LanguageToggle() {
  const { t } = useTranslation();
  const language = useLanguage();
  const setLanguage = usePreferences((s) => s.setLanguage);

  const choose = (next: Language) => {
    if (next === language) return;
    setLanguage(next); // (app)/_layout saves it to the profile
    showToast(t('toast.languageSaved'));
  };

  return (
    <View
      style={styles.track}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('language.label')}
    >
      {ORDER.map((l) => {
        const selected = l === language;
        return (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={t(`language.${l}`)}
            hitSlop={4}
            onPress={() => choose(l)}
            style={[styles.option, selected && styles.selected]}
          >
            <Text
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[
                styles.text,
                {
                  fontFamily: fontFamily(l, 'bold'),
                  color: selected ? colors.night : colors.lavender,
                },
              ]}
            >
              {SHORT[l]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    height: 40,
    padding: 3,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.5)',
    backgroundColor: colors.nightRaised,
  },
  option: {
    minWidth: 40,
    paddingHorizontal: 10,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.gold },
  text: { fontSize: 14 },
});
