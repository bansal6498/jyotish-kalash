import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { useLanguage } from '@/components/useLanguage';
import { colors, fontFamily, maxFontSizeMultiplier } from '@/theme';

/** Small numeric box with a label above, for typing a date or time instead of using the wheels. */
export function TypeBox({
  label,
  value,
  onChangeText,
  placeholder,
  maxLength,
  autoFocus,
  wide,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  maxLength: number;
  autoFocus?: boolean;
  wide?: boolean;
}) {
  const language = useLanguage();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.box, wide && styles.wide]}>
      <AppText variant="caption" weight="bold" color="goldDeep" style={styles.label}>
        {label.toUpperCase()}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={(text) => onChangeText(text.replace(/\D/g, ''))}
        placeholder={placeholder}
        placeholderTextColor={colors.lavenderMuted}
        keyboardType="number-pad"
        maxLength={maxLength}
        autoFocus={autoFocus}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          { fontFamily: fontFamily(language, 'bold') },
          focused && styles.focused,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, gap: 6 },
  wide: { flex: 1.4 },
  label: { letterSpacing: 1 },
  input: {
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    textAlign: 'center',
    fontSize: 20,
    color: colors.ink,
    paddingVertical: 0,
  },
  focused: { borderColor: colors.gold, borderWidth: 2 },
});
