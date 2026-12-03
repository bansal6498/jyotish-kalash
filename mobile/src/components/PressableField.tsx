import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { colors, radius, spacing, touchTarget } from '@/theme';

interface PressableFieldProps {
  label: string;
  value: string | undefined;
  placeholder: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  error?: string | undefined;
  disabled?: boolean;
}

/** Looks like a text field but opens a picker (date, time, state…). */
export function PressableField({
  label,
  value,
  placeholder,
  icon,
  onPress,
  error,
  disabled,
}: PressableFieldProps) {
  return (
    <View style={styles.container}>
      <AppText variant="label">{label}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ?? placeholder}`}
        accessibilityState={{ disabled: disabled === true }}
        disabled={disabled}
        onPress={onPress}
        style={[styles.field, error !== undefined && styles.error, disabled && styles.disabled]}
      >
        <AppText color={value ? 'text' : 'textMuted'} style={styles.value}>
          {value ?? placeholder}
        </AppText>
        <Ionicons name={icon} size={20} color={colors.textMuted} />
      </Pressable>
      {error !== undefined && (
        <AppText variant="caption" color="error">
          {error}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  value: { flex: 1 },
  error: { borderColor: colors.error },
  disabled: { opacity: 0.5 },
});
