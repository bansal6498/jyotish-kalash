import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { Gradient, SectionHeader, SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

function BookCard({
  gradient,
  border,
  art,
  title,
  body,
  accent,
  cta,
  onPress,
}: {
  gradient: string[];
  border: string;
  art: ReactNode;
  title: string;
  body: string;
  accent: string;
  cta: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${cta}: ${title}. ${body}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { borderColor: border }, pressed && styles.pressed]}
    >
      <Gradient colors={gradient} angle={160} />
      <View style={styles.top}>
        {art}
        <Ionicons name="arrow-forward" size={16} color={accent} />
      </View>
      <SerifText size={17} color="ivory" numberOfLines={1} adjustsFontSizeToFit>
        {title}
      </SerifText>
      <AppText color="lavenderMuted" style={styles.body}>
        {body}
      </AppText>
      <View style={[styles.cta, { backgroundColor: accent }]}>
        <AppText weight="bold" color="night" style={styles.ctaText}>
          {cta}
        </AppText>
      </View>
    </Pressable>
  );
}

/** The two doors to what the app sells: astrologer / Vastu consultations, and the shop. */
export function BookingSection() {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <SectionHeader title={t('home.bookTitle')} />
      <View style={styles.row}>
        <BookCard
          gradient={['#3A3486', colors.nightBar]}
          border="rgba(214,174,104,0.35)"
          art={
            <View style={styles.medallion}>
              {/* A North Indian Kundli chart (astrology) that is also a floor plan (Vastu). */}
              <Svg
                width={30}
                height={30}
                style={styles.chartIcon}
                viewBox="0 0 32 32"
                fill="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Path
                  d="M5 5h22v22H5zM5 5l22 22M27 5 5 27M16 5l11 11-11 11L5 16z"
                  stroke={colors.gold}
                  strokeWidth={1.3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <Path d="M16 12.5l3.5 3.5-3.5 3.5-3.5-3.5z" fill={colors.gold} />
              </Svg>
            </View>
          }
          title={t('home.astrologerTitle')}
          body={t('home.astrologerBody')}
          accent={colors.gold}
          cta={t('home.book')}
          onPress={() => router.navigate('/consult')}
        />
        <BookCard
          gradient={['#4A2C5E', colors.nightBar]}
          border="rgba(214,174,104,0.35)"
          art={
            <View style={styles.medallion}>
              <Ionicons name="bag-handle-outline" size={26} color={colors.gold} />
            </View>
          }
          title={t('home.shopTitle')}
          body={t('home.shopCardBody')}
          accent={colors.gold}
          cta={t('home.explore')}
          onPress={() => router.navigate('/shop')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 20, marginHorizontal: 20 },
  row: { marginTop: 10, flexDirection: 'row', gap: 12 },
  card: {
    flex: 1,
    minWidth: 0,
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    overflow: 'hidden',
    boxShadow: '0 10px 24px rgba(16,21,43,0.22)',
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  medallion: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: colors.gold,
    backgroundColor: colors.night,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Pinned to the middle of the 45px inner circle (48 minus the 1.5 borders): (45 - 30) / 2.
  chartIcon: { position: 'absolute', top: 7.5, left: 7.5 },
  // No line cap: narrow phones (SE) and Hindi wrap to a third line. Growing keeps both CTAs aligned.
  body: { marginTop: 2, fontSize: 12, lineHeight: 17, minHeight: 34, flexGrow: 1 },
  cta: {
    marginTop: 10,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { fontSize: 14 },
  pressed: { opacity: 0.85 },
});
