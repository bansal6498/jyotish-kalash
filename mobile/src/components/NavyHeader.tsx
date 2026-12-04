import { Ionicons } from '@expo/vector-icons';
import { router, useCanGoBack, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, type ComponentProps, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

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
  title,
  subtitle,
  back,
  right,
  children,
}: {
  title: string;
  subtitle?: string | undefined;
  /** Show a back button (default: when there is somewhere to go back to). */
  back?: boolean;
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
          <NavyIconButton
            icon="arrow-back"
            label={t('common.back')}
            onPress={() => router.back()}
          />
        )}
        <View style={styles.flex}>
          <SerifText
            size={24}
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
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
    gap: 14,
  },
  rings: { position: 'absolute', top: 0, right: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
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
