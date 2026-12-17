import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { useLanguage } from '@/components/useLanguage';
import { colors, fontFamily, maxFontSizeMultiplier } from '@/theme';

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
  compact,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  label: string;
  compact?: boolean;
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
          compact && styles.trackCompact,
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
            compact && styles.knobCompact,
            {
              backgroundColor: anim.interpolate({
                inputRange: [0, 1],
                outputRange: ['#FFFFFF', colors.gold],
              }),
              transform: [
                {
                  translateX: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, compact ? 16 : 22],
                  }),
                },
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
  compact,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  value: string | undefined;
  placeholder: string;
  onPress: () => void;
  highlight?: boolean;
  disabled?: boolean;
  error?: boolean;
  accessibilityLabel: string;
  compact?: boolean;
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
        compact && styles.boxCompact,
        highlight && !filled && styles.boxHighlight,
        error && styles.boxError,
        disabled && styles.boxDisabled,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons
        name={icon}
        size={compact ? 17 : 19}
        color={disabled ? colors.lavenderMuted : colors.goldDeep}
      />
      <AppText
        weight="bold"
        size={compact ? 14 : undefined}
        color={disabled ? 'lavenderMuted' : filled ? 'ink' : 'goldDeep'}
        numberOfLines={1}
        style={styles.flex}
      >
        {value ?? placeholder}
      </AppText>
    </Pressable>
  );
}

/** Full-name text box with a green tick once filled. */
export function NameInput({
  label,
  value,
  onChangeText,
  onBlur,
  placeholder,
  error,
  compact,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  onBlur?: () => void;
  placeholder: string;
  error?: boolean;
  compact?: boolean;
}) {
  const language = useLanguage();
  return (
    <View style={[styles.inputBox, compact && styles.inputBoxCompact, error && styles.boxError]}>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        autoCapitalize="words"
        autoComplete="name"
        maxLength={100}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={[styles.input, { fontFamily: fontFamily(language, 'bold') }]}
      />
      {value.trim().length > 0 && <Ionicons name="checkmark" size={20} color="#2E8B6A" />}
    </View>
  );
}

/** Birth place box: search prompt when empty, city + region and "Change" once picked. */
export function PlaceBox({
  label,
  place,
  onPress,
  error,
  compact,
}: {
  label: string;
  place: { placeName?: string | undefined } | null;
  onPress: () => void;
  error?: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const [title, ...rest] = (place?.placeName ?? '').split(',').map((s) => s.trim());
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: place?.placeName ?? t('kundliForm.placeEmpty') }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.placeBox,
        compact && styles.placeBoxCompact,
        error && styles.boxError,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.placeIcon, compact && styles.placeIconCompact]}>
        <Ionicons
          name={place ? 'location-outline' : 'search'}
          size={compact ? 16 : 18}
          color={colors.goldDeep}
        />
      </View>
      {place ? (
        <>
          <View style={styles.flex}>
            <AppText weight="bold" color="ink" numberOfLines={1}>
              {title}
            </AppText>
            {rest.length > 0 && (
              <AppText variant="caption" color="inkMuted" numberOfLines={1}>
                {rest.join(', ')}
              </AppText>
            )}
          </View>
          <AppText variant="caption" weight="bold" color="goldDeep">
            {t('common.change')}
          </AppText>
        </>
      ) : (
        <AppText weight="bold" color="goldDeep" style={styles.flex} numberOfLines={1}>
          {t('kundliForm.placeEmpty')}
        </AppText>
      )}
    </Pressable>
  );
}

/** Pale panel row with a bold label and a switch (e.g. "birth time not known"). */
export function ToggleRow({
  label,
  value,
  onChange,
  disabled,
  compact,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <View style={[styles.toggleRow, compact && styles.toggleRowCompact]}>
      <AppText weight="bold" color="ink" size={compact ? 12 : undefined} style={styles.flex}>
        {label}
      </AppText>
      <Toggle
        label={label}
        value={value}
        onChange={onChange}
        {...(disabled !== undefined && { disabled })}
        {...(compact !== undefined && { compact })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 54,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: 0 },
  placeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  placeIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#F6F2E9',
  },
  track: { width: 52, height: 30, borderRadius: 15, padding: 3, justifyContent: 'center' },
  knob: {
    width: 24,
    height: 24,
    borderRadius: 12,
    boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
  },
  trackCompact: { width: 42, height: 24, borderRadius: 12, padding: 3 },
  knobCompact: { width: 18, height: 18, borderRadius: 9 },
  inputBoxCompact: { height: 40, paddingHorizontal: 12, borderRadius: 12 },
  placeBoxCompact: {
    minHeight: 44,
    paddingVertical: 4,
    paddingHorizontal: 8,
    gap: 8,
    borderRadius: 12,
  },
  placeIconCompact: { width: 30, height: 30, borderRadius: 8 },
  toggleRowCompact: { flex: 1, minHeight: 44, paddingHorizontal: 10, gap: 8, borderRadius: 12 },
  boxCompact: { height: 40, paddingHorizontal: 10, gap: 6, borderRadius: 12 },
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
