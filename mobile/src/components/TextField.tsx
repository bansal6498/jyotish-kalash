import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { AppText } from '@/components/AppText';
import { useLanguage } from '@/components/useLanguage';
import { colors, fontFamily, maxFontSizeMultiplier, radius, spacing, touchTarget } from '@/theme';

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  optionalLabel?: string;
  prefix?: string;
  /** Hide the visible label (it still names the input for screen readers). */
  hideLabel?: boolean;
}

export function TextField({
  label,
  error,
  hint,
  optionalLabel,
  prefix,
  hideLabel,
  style,
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const language = useLanguage();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.error : focused ? colors.primary : colors.borderStrong;

  return (
    <View style={styles.container}>
      {hideLabel !== true && (
        <AppText variant="label" color="text">
          {label}
          {optionalLabel !== undefined && (
            <AppText variant="caption" color="textMuted">{` (${optionalLabel})`}</AppText>
          )}
        </AppText>
      )}
      <View style={[styles.inputRow, { borderColor }]}>
        {prefix !== undefined && (
          <AppText color="textMuted" style={styles.prefix}>
            {prefix}
          </AppText>
        )}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.textMuted}
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[styles.input, { fontFamily: fontFamily(language, 'regular') }, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
      </View>
      {error !== undefined ? (
        <AppText variant="caption" color="error" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : (
        hint !== undefined && (
          <AppText variant="caption" color="textMuted">
            {hint}
          </AppText>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget,
    borderWidth: 1,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  prefix: { marginRight: spacing.sm },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingVertical: spacing.sm },
});
