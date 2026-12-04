import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Compass, VASTU_TEAL } from '@/features/home/Compass';
import { Gradient, SectionHeader, SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

function BookCard({
  gradient,
  border,
  art,
  title,
  body,
  accent,
  onPress,
}: {
  gradient: string[];
  border: string;
  art: ReactNode;
  title: string;
  body: string;
  accent: string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('home.book')}: ${title}. ${body}`}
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
      <AppText color="lavenderMuted" numberOfLines={2} style={styles.body}>
        {body}
      </AppText>
      <View style={[styles.cta, { backgroundColor: accent }]}>
        <AppText weight="bold" color="night" style={styles.ctaText}>
          {t('home.book')}
        </AppText>
      </View>
    </Pressable>
  );
}

/** The two things the app sells most: an astrologer consultation and a Vastu consultation. */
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
              <Image
                source={require('../../../assets/brand/logo-emblem-gold.png')}
                style={styles.emblem}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
            </View>
          }
          title={t('home.astrologerTitle')}
          body={t('home.astrologerBody')}
          accent={colors.gold}
          onPress={() => router.navigate('/consult')}
        />
        <BookCard
          gradient={['#1D4A50', colors.nightBar]}
          border="rgba(127,209,185,0.35)"
          art={<Compass direction="ne" size={48} />}
          title={t('home.vastuTitle')}
          body={t('home.vastuBody')}
          accent={VASTU_TEAL}
          onPress={() => router.navigate('/consult')}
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
  emblem: { width: 30, height: 33 },
  body: { marginTop: 2, fontSize: 12, lineHeight: 17, minHeight: 34 },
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
