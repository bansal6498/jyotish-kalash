import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '@/theme';

interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  tone?: 'surface' | 'primary' | 'muted';
  style?: StyleProp<ViewStyle>;
}

const tones = {
  surface: { backgroundColor: colors.surface, borderColor: colors.border },
  primary: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  muted: { backgroundColor: colors.surfaceMuted, borderColor: colors.surfaceMuted },
};

export function Card({
  children,
  onPress,
  accessibilityLabel,
  tone = 'surface',
  style,
}: CardProps) {
  if (!onPress) return <View style={[styles.card, tones[tone], style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.card, tones[tone], pressed && styles.pressed, style]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  pressed: { opacity: 0.85 },
});
