import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Language } from '@/i18n';
import { colors, fontFamily, maxFontSizeMultiplier } from '@/theme';

// Each option is written in its own script, so it uses its own font regardless of the UI language.
// The round badge shows a sample of the script (decorative, hidden from screen readers).
const GLYPH: Record<Language, string> = { en: 'Aa', hi: 'अ' };

interface LanguageOptionProps {
  language: Language;
  label: string;
  /** One short line under the label, in the option's own language. */
  hint?: string;
  selected: boolean;
  onPress: () => void;
}

export function LanguageOption({ language, label, hint, selected, onPress }: LanguageOptionProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={hint ? `${label}, ${hint}` : label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        selected && styles.selected,
        pressed && !selected && styles.pressed,
      ]}
    >
      <View
        style={[styles.badge, selected && styles.badgeSelected]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Text
          maxFontSizeMultiplier={1.2}
          style={[
            styles.glyph,
            { fontFamily: fontFamily(language, 'bold') },
            selected && styles.glyphSelected,
          ]}
        >
          {GLYPH[language]}
        </Text>
      </View>

      <View style={styles.text}>
        <Text
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[styles.label, { fontFamily: fontFamily(language, 'bold') }]}
        >
          {label}
        </Text>
        {hint !== undefined && (
          <Text
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[styles.hint, { fontFamily: fontFamily(language, 'regular') }]}
          >
            {hint}
          </Text>
        )}
      </View>

      <View style={[styles.check, selected && styles.checkSelected]}>
        {selected && <Ionicons name="checkmark" size={16} color={colors.night} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 76,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.gold,
    backgroundColor: colors.goldWash,
    boxShadow: '0 6px 16px rgba(122,90,34,0.14)',
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.35)',
  },
  badgeSelected: { backgroundColor: colors.night, borderColor: colors.gold },
  glyph: { fontSize: 18, lineHeight: 28, color: colors.goldDeep },
  glyphSelected: { color: colors.gold },
  text: { flex: 1, gap: 1 },
  label: { fontSize: 18, lineHeight: 28, color: colors.ink },
  hint: { fontSize: 13, lineHeight: 20, color: colors.inkMuted },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkSelected: { backgroundColor: colors.gold, borderColor: colors.gold },
});
