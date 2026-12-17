import { Ionicons } from '@expo/vector-icons';
import { useCanGoBack, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { SerifText } from '@/features/home/ui';
import { goBack } from '@/lib/navHistory';
import { colors } from '@/theme';

/** Radius of the header's rounded bottom; pass it as Screen `headerOverlap` for a seamless scroll. */
export const NAVY_HEADER_RADIUS = 28;

/** 40 dp round gold-ringed icon button for navy headers. */
export function NavyIconButton({
  icon,
  label,
  onPress,
  disabled,
  tone = 'gold',
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'gold' | 'rose';
}) {
  const color = tone === 'rose' ? '#F2B6A8' : colors.gold;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled === true }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.round,
        tone === 'rose' && styles.roundRose,
        (pressed || disabled) && styles.dim,
      ]}
    >
      <Ionicons name={icon} size={19} color={color} />
    </Pressable>
  );
}

/**
 * Navy page header in the Home style: faint gold rings, serif title, rounded bottom. Draws under
 * the status bar (give the Screen `edges={[]}`) and switches the status bar to light icons.
 */
export function NavyHeader({
  eyebrow,
  title,
  titleSize = 24,
  subtitle,
  back,
  onBack,
  right,
  children,
}: {
  /** Small gold line above the title (e.g. a greeting). */
  eyebrow?: string | undefined;
  title: string;
  titleSize?: number;
  subtitle?: string | undefined;
  /** Show a back button (default: when there is somewhere to go back to). */
  back?: boolean;
  /** Override what Back does (default: router.back()). */
  onBack?: () => void;
  right?: ReactNode;
  /** Extra content under the title (e.g. key facts). */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const canGoBack = useCanGoBack();
  const showBack = back ?? canGoBack;

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );

  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={300} height={220} viewBox="0 0 300 220" style={styles.rings}>
          <G fill="none" stroke={colors.gold} strokeOpacity={0.13}>
            <Circle cx={260} cy={50} r={60} />
            <Circle cx={260} cy={50} r={90} />
            <Circle cx={260} cy={50} r={120} strokeDasharray="2 6" />
          </G>
        </Svg>
      </View>
      <View style={styles.row}>
        {showBack && (
          <NavyIconButton icon="arrow-back" label={t('common.back')} onPress={onBack ?? goBack} />
        )}
        <View style={styles.flex}>
          {eyebrow !== undefined && (
            <AppText variant="caption" color="gold" numberOfLines={1} style={styles.eyebrow}>
              {eyebrow}
            </AppText>
          )}
          <SerifText
            size={titleSize}
            color="ivory"
            numberOfLines={1}
            adjustsFontSizeToFit
            accessibilityRole="header"
          >
            {title}
          </SerifText>
          {subtitle !== undefined && (
            <AppText variant="caption" color="lavender" numberOfLines={1}>
              {subtitle}
            </AppText>
          )}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.night,
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomLeftRadius: NAVY_HEADER_RADIUS,
    borderBottomRightRadius: NAVY_HEADER_RADIUS,
    overflow: 'hidden',
    gap: 14,
  },
  rings: { position: 'absolute', top: 0, right: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  eyebrow: { letterSpacing: 0.4 },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.5)',
    backgroundColor: colors.nightRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundRose: { borderColor: 'rgba(232,140,120,0.45)' },
  dim: { opacity: 0.6 },
});
