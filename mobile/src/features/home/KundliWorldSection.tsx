import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { useKundli } from '@/features/astrology/api';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { Gradient, SectionTitle, SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

const ROSE = '#E59AB5';
const ROSE_TEXT = '#F0B4C9';

/** 84px gold-ringed medallion with a soft inner glow. */
function Medallion({ glow, children }: { glow: string; children: ReactNode }) {
  return (
    <View style={styles.medallionHalo}>
      <View style={styles.medallion}>
        <Svg width={84} height={84} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id={`med${glow}`} cx="50%" cy="40%" r="50%">
              <Stop offset="0" stopColor={glow} />
              <Stop offset="0.75" stopColor="#1B1D45" />
              <Stop offset="1" stopColor="#1B1D45" />
            </RadialGradient>
          </Defs>
          <Circle cx={42} cy={42} r={42} fill={`url(#med${glow})`} />
        </Svg>
        {children}
      </View>
    </View>
  );
}

function ChartIcon() {
  return (
    <Svg
      width={48}
      height={48}
      viewBox="0 0 48 48"
      fill="none"
      stroke={colors.gold}
      strokeWidth={1.6}
      strokeLinejoin="round"
    >
      <Rect x={4} y={4} width={40} height={40} rx={3} />
      <Path d="M4 4 44 44M44 4 4 44M24 4 44 24 24 44 4 24z" />
      <Circle cx={24} cy={14} r={2.4} fill="#F2A649" stroke="none" />
      <Circle cx={14} cy={24} r={1.8} fill={colors.ivory} stroke="none" />
      <Circle cx={34} cy={24} r={1.8} fill="#9C8BE0" stroke="none" />
    </Svg>
  );
}

function MatchIcon() {
  return (
    <Svg
      width={54}
      height={40}
      viewBox="0 0 54 40"
      fill="none"
      strokeWidth={1.5}
      strokeLinejoin="round"
    >
      <G stroke={colors.gold}>
        <Rect x={3} y={6} width={28} height={28} rx={2} transform="rotate(-8 17 20)" />
        <Path d="M17 6 31 20 17 34 3 20z" transform="rotate(-8 17 20)" />
      </G>
      <G stroke={ROSE}>
        <Rect x={23} y={6} width={28} height={28} rx={2} transform="rotate(8 37 20)" />
        <Path d="M37 6 51 20 37 34 23 20z" transform="rotate(8 37 20)" />
      </G>
    </Svg>
  );
}

function FeatureCard({
  gradient,
  border,
  medallion,
  title,
  body,
  cta,
  ctaColor,
  ctaBg,
  onPress,
}: {
  gradient: string[];
  border: string;
  medallion: ReactNode;
  title: string;
  body: string;
  cta: string;
  ctaColor: string;
  ctaBg: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { borderColor: border }, pressed && styles.pressed]}
    >
      <Gradient colors={gradient} angle={165} />
      {medallion}
      <SerifText
        size={20}
        color="ivory"
        style={styles.title}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {title}
      </SerifText>
      <AppText variant="caption" color="lavenderMuted" align="center" style={styles.body}>
        {body}
      </AppText>
      <View style={[styles.cta, { backgroundColor: ctaBg }]}>
        <AppText variant="caption" weight="bold" style={{ color: ctaColor }}>
          {cta}
        </AppText>
        <Ionicons name="arrow-forward" size={12} color={ctaColor} />
      </View>
    </Pressable>
  );
}

/** Kundli (opens the primary profile's chart, or the birth-details form) and Kundli matching. */
export function KundliWorldSection() {
  const { t } = useTranslation();
  const profiles = useBirthProfiles();
  const primary = profiles.data?.find((p) => p.isPrimary);
  const chart = useKundli(primary?.id).data?.chart;

  return (
    <View style={styles.section}>
      <SectionTitle>{t('home.kundliWorld')}</SectionTitle>
      <View style={styles.row}>
        <FeatureCard
          gradient={['#2B2A6B', colors.nightBar]}
          border="rgba(214,174,104,0.3)"
          medallion={
            <Medallion glow="#3A3486">
              <ChartIcon />
            </Medallion>
          }
          title={t('nav.kundli')}
          body={
            chart
              ? t('home.kundliSigns', {
                  lagna: t(`astro.sign.${chart.lagna.sign}`),
                  moon: t(`astro.sign.${chart.moonSign}`),
                })
              : t('home.kundliCreate')
          }
          cta={t('home.kundliView')}
          ctaColor={colors.gold}
          ctaBg="rgba(214,174,104,0.14)"
          onPress={() =>
            primary
              ? router.navigate({ pathname: '/kundli/[id]', params: { id: primary.id } })
              : router.navigate('/kundli')
          }
        />
        <FeatureCard
          gradient={['#3A2B5E', colors.nightBar]}
          border="rgba(229,154,181,0.32)"
          medallion={
            <View>
              <Medallion glow="#4A2F5E">
                <MatchIcon />
              </Medallion>
              <View style={styles.badge}>
                <AppText weight="bold" color="night" style={styles.badgeText}>
                  36
                </AppText>
              </View>
            </View>
          }
          title={t('home.matchingTitle')}
          body={t('home.matchingCardBody')}
          cta={t('home.matchingCta')}
          ctaColor={ROSE_TEXT}
          ctaBg="rgba(229,154,181,0.14)"
          onPress={() => router.navigate('/matching')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 28, marginHorizontal: 20 },
  row: { marginTop: 12, flexDirection: 'row', gap: 12 },
  card: {
    flex: 1,
    minWidth: 0,
    borderRadius: 24,
    paddingTop: 20,
    paddingHorizontal: 14,
    paddingBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    alignItems: 'center',
    boxShadow: '0 12px 28px rgba(0,0,0,0.28)',
  },
  medallionHalo: { padding: 6, borderRadius: 48, backgroundColor: 'rgba(214,174,104,0.08)' },
  medallion: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 1.5,
    borderColor: colors.gold,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: 0,
    top: 2,
    minWidth: 30,
    height: 24,
    paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.nightBar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 12.5, lineHeight: 16 },
  title: { marginTop: 8 },
  body: { marginTop: 2, marginBottom: 12, fontSize: 12.5 },
  cta: {
    marginTop: 'auto',
    minHeight: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pressed: { opacity: 0.85 },
});
