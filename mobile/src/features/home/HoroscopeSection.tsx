import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { useLanguage } from '@/components/useLanguage';
import { useDailyHoroscopes } from '@/features/astrology/api';
import { ZODIAC_SIGNS, type ZodiacSign } from '@/features/astrology/types';
import { useMoonSign } from '@/features/astrology/useMoonSign';
import { SectionTitle, SerifText } from '@/features/home/ui';
import { todayIst } from '@/lib/dates';
import { colors, serifFamily } from '@/theme';

function SignChip({
  sign,
  selected,
  mine,
  onPress,
}: {
  sign: ZodiacSign;
  selected: boolean;
  mine: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const name = t(`astro.sign.${sign}`);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={mine ? `${name}, ${t('home.moonSignBadge')}` : name}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
    >
      <View style={[styles.circle, selected ? styles.circleOn : styles.circleOff]}>
        <AppText
          style={[
            styles.short,
            { fontFamily: serifFamily, fontSize: language === 'hi' ? 17 : 18 },
            { color: selected ? colors.gold : colors.nightRaised },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {t(`astro.signShort.${sign}`)}
        </AppText>
        {mine && <View style={styles.mineDot} />}
      </View>
      <AppText
        variant="caption"
        weight={selected ? 'bold' : 'medium'}
        color="ink"
        numberOfLines={1}
        style={styles.chipLabel}
      >
        {name}
      </AppText>
    </Pressable>
  );
}

/** Sign picker plus the chosen sign's horoscope for today (defaults to the user's Moon sign). */
export function HoroscopeSection() {
  const { t, i18n } = useTranslation();
  const moonSign = useMoonSign();
  const [picked, setPicked] = useState<ZodiacSign>();
  const sign = picked ?? moonSign;
  const query = useDailyHoroscopes(todayIst());
  const entry = sign ? query.data?.find((h) => h.sign === sign) : undefined;
  const text = entry?.available ? (i18n.language === 'hi' ? entry.textHi : entry.textEn) : null;

  return (
    <View style={styles.section}>
      <View style={styles.pad}>
        <SectionTitle>{t('home.horoscopeTitle')}</SectionTitle>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        accessibilityRole="tablist"
      >
        {ZODIAC_SIGNS.map((s) => (
          <SignChip
            key={s}
            sign={s}
            selected={s === sign}
            mine={s === moonSign}
            onPress={() => setPicked(s)}
          />
        ))}
      </ScrollView>

      <View style={styles.card}>
        <SerifText size={40} color="gold" style={styles.quote} accessible={false}>
          “
        </SerifText>
        {sign === undefined ? (
          <AppText color="inkMuted">{t('horoscope.homeNoSign')}</AppText>
        ) : text ? (
          <SerifText size={17} numberOfLines={6} style={styles.text}>
            {text}
          </SerifText>
        ) : query.data !== undefined || query.isError ? (
          <AppText color="inkMuted">
            {t('horoscope.notPublished', { sign: t(`astro.sign.${sign}`) })}
          </AppText>
        ) : (
          <ActivityIndicator color={colors.goldDeep} />
        )}
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push(sign ? { pathname: '/horoscope', params: { sign } } : '/horoscope')
          }
          style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
        >
          <AppText variant="label" weight="bold" color="goldDeep">
            {t('home.readFullHoroscope')}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  pad: { paddingHorizontal: 20 },
  chips: { gap: 10, paddingHorizontal: 20, paddingTop: 12 },
  chip: { width: 62, alignItems: 'center', gap: 5 },
  circle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  circleOn: { backgroundColor: colors.night, borderWidth: 2, borderColor: colors.gold },
  circleOff: { backgroundColor: colors.surface, borderWidth: 1, borderColor: '#E2DCCD' },
  short: { textAlign: 'center', lineHeight: 26 },
  mineDot: {
    position: 'absolute',
    top: 1,
    right: 3,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.ivory,
  },
  chipLabel: { fontSize: 12 },
  card: {
    marginTop: 14,
    marginHorizontal: 20,
    borderRadius: 24,
    padding: 18,
    gap: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    boxShadow: '0 10px 30px rgba(16,21,43,0.07)',
  },
  quote: { height: 22, lineHeight: 52 },
  text: { lineHeight: 27 },
  cta: {
    marginTop: 12,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
