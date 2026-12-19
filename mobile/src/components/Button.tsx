import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from 'react-native';
import { AppText } from '@/components/AppText';
import { colors, radius, spacing, touchTarget, type ColorName } from '@/theme';

type Variant = 'primary' | 'gold' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  title: string;
  variant?: Variant;
  loading?: boolean;
  fullWidth?: boolean;
}

const variantStyles: Record<
  Variant,
  { bg: string; pressed: string; text: ColorName; border?: string }
> = {
  // One primary treatment app-wide: solid gold with navy text, as on Home (DESIGN_SYSTEM.md).
  primary: { bg: colors.gold, pressed: colors.goldPressed, text: 'night' },
  // Kept as an alias of primary for existing call sites.
  gold: { bg: colors.gold, pressed: colors.goldPressed, text: 'night' },
  secondary: {
    bg: colors.surface,
    pressed: colors.surfaceMuted,
    text: 'primary',
    border: colors.primary,
  },
  ghost: { bg: 'transparent', pressed: colors.surfaceMuted, text: 'primary' },
  danger: { bg: colors.surface, pressed: colors.errorSoft, text: 'error', border: colors.error },
};

export function Button({
  title,
  variant = 'primary',
  loading = false,
  fullWidth = true,
  disabled,
  ...rest
}: ButtonProps) {
  const v = variantStyles[variant];
  const isDisabled = disabled === true || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        fullWidth && styles.fullWidth,
        { backgroundColor: pressed ? v.pressed : v.bg },
        v.border !== undefined && { borderWidth: 1, borderColor: v.border },
        isDisabled && styles.disabled,
      ]}
      {...rest}
    >
      <View style={styles.content}>
        {loading && <ActivityIndicator color={colors[v.text]} />}
        {/* One line: Android can measure Devanagari slightly narrow and wrap the last word out of view. */}
        <AppText variant="label" weight="bold" color={v.text} align="center" numberOfLines={1}>
          {title}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  fullWidth: { alignSelf: 'stretch' },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  disabled: { opacity: 0.5 },
});
