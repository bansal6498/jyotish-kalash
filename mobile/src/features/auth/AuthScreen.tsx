import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { OfflineBanner } from '@/components/OfflineBanner';
import { HeroBackdrop, SerifText } from '@/features/home/ui';
import { colors, spacing } from '@/theme';

const EMBLEM = require('../../../assets/brand/logo-emblem-gold.png');
const EMBLEM_ASPECT = 680 / 615;
const HERO_RADIUS = 28;
const GLOW_PAD = 80;

interface AuthScreenProps {
  /** Top-left control on the navy hero (e.g. a back button). */
  left?: ReactNode;
  /** Top-right control on the navy hero (e.g. the language pill). */
  right?: ReactNode;
  /** Emblem height in dp; smaller on follow-up steps. */
  emblemSize?: number;
  /** Show the app name and tagline under the emblem. */
  showName?: boolean;
  title: string;
  subtitle?: ReactNode;
  /** Content of the white form card. */
  children: ReactNode;
  /** Small area pinned to the bottom (e.g. "Skip for now"). */
  footer?: ReactNode;
}

/**
 * Frame for the sign-in steps in the Home style: navy night-sky hero with the gold emblem,
 * serif title on ivory, and a white form card. Draws under the status bar with light icons.
 */
export function AuthScreen({
  left,
  right,
  emblemSize = 104,
  showName = true,
  title,
  subtitle,
  children,
  footer,
}: AuthScreenProps) {
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <AuthHero left={left} right={right} emblemSize={emblemSize} showName={showName} />
          <OfflineBanner />
          <View style={styles.body}>
            <View style={styles.titleBlock}>
              <SerifText size={22} accessibilityRole="header">
                {title}
              </SerifText>
              {typeof subtitle === 'string' ? (
                <AppText color="inkMuted">{subtitle}</AppText>
              ) : (
                subtitle
              )}
            </View>
            <View style={styles.card}>{children}</View>
          </View>
        </ScrollView>
        {footer !== undefined && <View style={styles.footer}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function AuthHero({
  left,
  right,
  emblemSize,
  showName,
}: {
  left: ReactNode;
  right: ReactNode;
  emblemSize: number;
  showName: boolean;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const glow = emblemSize + GLOW_PAD;
  return (
    <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
      <HeroBackdrop />

      <View style={styles.topRow}>
        <View>{left}</View>
        <View>{right}</View>
      </View>

      <View style={[styles.emblemWrap, { width: glow, height: glow }]}>
        <Svg width={glow} height={glow} style={styles.glow}>
          <Defs>
            <RadialGradient id="authGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.gold} stopOpacity={0.22} />
              <Stop offset="1" stopColor={colors.gold} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={glow / 2} cy={glow / 2} r={glow / 2} fill="url(#authGlow)" />
        </Svg>
        <Image
          source={EMBLEM}
          style={{ width: emblemSize, height: emblemSize * EMBLEM_ASPECT }}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel={t('common.appName')}
          accessibilityIgnoresInvertColors
        />
      </View>

      {showName && (
        <View style={styles.heroText}>
          <SerifText size={28} color="ivory" style={styles.center}>
            {t('common.appName')}
          </SerifText>
          <AppText variant="caption" color="lavender" align="center">
            {t('auth.heroTagline')}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory },
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  center: { textAlign: 'center' },

  hero: {
    backgroundColor: colors.night,
    paddingHorizontal: 20,
    paddingBottom: 28,
    borderBottomLeftRadius: HERO_RADIUS,
    borderBottomRightRadius: HERO_RADIUS,
    overflow: 'hidden',
    alignItems: 'center',
  },
  topRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 40,
  },
  emblemWrap: { alignItems: 'center', justifyContent: 'center', marginTop: -8 },
  glow: { position: 'absolute' },
  heroText: { alignSelf: 'stretch', gap: 2, marginTop: -12 },

  body: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: spacing.xl, gap: spacing.lg },
  titleBlock: { gap: spacing.xs },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 18,
    gap: spacing.lg,
    boxShadow: '0 8px 20px rgba(16,21,43,0.06)',
  },
  footer: { alignItems: 'center', paddingVertical: spacing.md },
});
