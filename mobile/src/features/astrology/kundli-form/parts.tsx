import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { AppText } from '@/components/AppText';
import { colors } from '@/theme';

/** Bold field label above a control. */
export function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <AppText variant="label" weight="bold" color="ink">
      {children}
    </AppText>
  );
}

export function FieldError({ message }: { message: string | undefined }) {
  if (message === undefined) return null;
  return (
    <AppText variant="caption" color="error" accessibilityLiveRegion="polite">
      {message}
    </AppText>
  );
}

/** Navy-and-gold switch, drawn the same on iOS and Android. */
export function Toggle({
  value,
  onChange,
  disabled,
  label,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  const [anim] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    Animated.timing(anim, {
      toValue: value ? 1 : 0,
      duration: 160,
      useNativeDriver: false,
    }).start();
  }, [value, anim]);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: disabled === true }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      hitSlop={8}
      style={disabled && styles.dim}
    >
      <Animated.View
        style={[
          styles.track,
          {
            backgroundColor: anim.interpolate({
              inputRange: [0, 1],
              outputRange: ['#E4DDCD', colors.night],
            }),
          },
        ]}
      >
        <Animated.View
          style={[
            styles.knob,
            {
              backgroundColor: anim.interpolate({
                inputRange: [0, 1],
                outputRange: ['#FFFFFF', colors.gold],
              }),
              transform: [
                { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [0, 22] }) },
              ],
            },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

/** Tappable box that opens a picker (date, time): icon + value or placeholder. */
export function PickerBox({
  icon,
  value,
  placeholder,
  onPress,
  highlight,
  disabled,
  error,
  accessibilityLabel,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  value: string | undefined;
  placeholder: string;
  onPress: () => void;
  highlight?: boolean;
  disabled?: boolean;
  error?: boolean;
  accessibilityLabel: string;
}) {
  const filled = value !== undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: value ?? placeholder }}
      accessibilityState={{ disabled: disabled === true }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.box,
        highlight && !filled && styles.boxHighlight,
        error && styles.boxError,
        disabled && styles.boxDisabled,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={19} color={disabled ? colors.lavenderMuted : colors.goldDeep} />
      <AppText
        weight="bold"
        color={disabled ? 'lavenderMuted' : filled ? 'ink' : 'goldDeep'}
        numberOfLines={1}
        style={styles.flex}
      >
        {value ?? placeholder}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  track: { width: 52, height: 30, borderRadius: 15, padding: 3, justifyContent: 'center' },
  knob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
  },
  dim: { opacity: 0.5 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  boxHighlight: {
    borderColor: colors.gold,
    borderWidth: 2,
    backgroundColor: '#FFFBF2',
    boxShadow: '0 0 0 4px rgba(214,174,104,0.18)',
  },
  boxError: { borderColor: colors.error },
  boxDisabled: { backgroundColor: colors.surfaceMuted, borderColor: colors.hairline },
  pressed: { opacity: 0.75 },
});
