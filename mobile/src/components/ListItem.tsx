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
  /** Buttons at the end of a tappable row (e.g. edit, delete), kept outside its press area. */
  actions?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
}

export function ListItem({
  title,
  subtitle,
  icon,
  badge,
  right,
  actions,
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
      {right ??
        (onPress && actions === undefined && (
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        ))}
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;
  const pressable = (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        actions !== undefined && styles.withActions,
        pressed && styles.pressed,
      ]}
    >
      {content}
    </Pressable>
  );
  if (actions === undefined) return pressable;
  // Siblings, not children: nested buttons would be merged into the row for screen readers.
  return (
    <View style={styles.actionsRow}>
      {pressable}
      <View style={styles.actions}>{actions}</View>
    </View>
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
  actionsRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface },
  withActions: { flex: 1, paddingRight: 0 },
  actions: { flexDirection: 'row', paddingRight: spacing.xs },
  text: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  badge: {
    paddingHorizontal: spacing.sm,
    borderRadius: 999,
    backgroundColor: colors.primarySoft,
  },
});
