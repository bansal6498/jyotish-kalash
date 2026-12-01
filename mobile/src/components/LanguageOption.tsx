import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { Language } from '@/i18n';
import { colors, fontFamily, maxFontSizeMultiplier, radius, spacing } from '@/theme';

// Each option is written in its own script, so it uses its own font regardless of the UI language.
interface LanguageOptionProps {
  language: Language;
  label: string;
  selected: boolean;
  onPress: () => void;
}

export function LanguageOption({ language, label, selected, onPress }: LanguageOptionProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.option, selected && styles.selected]}
    >
      <Text
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={[styles.label, { fontFamily: fontFamily(language, 'medium') }]}
      >
        {label}
      </Text>
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={24}
        color={selected ? colors.primary : colors.borderStrong}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.lg,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  label: { flex: 1, fontSize: 20, lineHeight: 32, color: colors.text },
});
