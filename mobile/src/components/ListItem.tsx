import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { colors, spacing, touchTarget } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface ListItemProps {
  title: string;
  subtitle?: string | undefined;
  icon?: IconName;
  badge?: string | undefined;
  right?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
}

export function ListItem({
  title,
  subtitle,
  icon,
  badge,
  right,
  onPress,
  destructive,
}: ListItemProps) {
  const content = (
    <>
      {icon && (
        <Ionicons name={icon} size={22} color={destructive ? colors.error : colors.primary} />
      )}
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <AppText variant="body" weight="medium" color={destructive ? 'error' : 'text'}>
            {title}
          </AppText>
          {badge !== undefined && (
            <View style={styles.badge}>
              <AppText variant="caption" weight="medium" color="primary">
                {badge}
              </AppText>
            </View>
          )}
        </View>
        {subtitle !== undefined && (
          <AppText variant="caption" color="textMuted">
            {subtitle}
          </AppText>
        )}
      </View>
      {right ?? (onPress && <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />)}
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchTarget + spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  text: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  badge: {
    paddingHorizontal: spacing.sm,
    borderRadius: 999,
    backgroundColor: colors.primarySoft,
  },
});
