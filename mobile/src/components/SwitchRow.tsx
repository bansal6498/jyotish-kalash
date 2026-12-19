import { StyleSheet, Switch, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { colors, spacing, touchTarget } from '@/theme';

/** A settings row with a label, an optional explanation and an on/off switch. */
export function SwitchRow({
  label,
  hint,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  hint?: string | undefined;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean | undefined;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <AppText variant="body" weight="medium">
          {label}
        </AppText>
        {hint !== undefined && (
          <AppText variant="caption" color="textMuted">
            {hint}
          </AppText>
        )}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled === true}
        trackColor={{ false: colors.switchOff, true: colors.gold }}
        ios_backgroundColor={colors.switchOff}
        thumbColor={colors.surface}
      />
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
  text: { flex: 1, gap: 2 },
});
