import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useDailyHoroscopes } from '@/features/astrology/api';
import { ZODIAC_SIGNS, type ZodiacSign } from '@/features/astrology/types';
import { useMoonSign } from '@/features/astrology/useMoonSign';
import { SectionHeader, SerifText } from '@/features/home/ui';
import { ZodiacGlyph } from '@/features/home/ZodiacGlyph';
import { todayIst } from '@/lib/dates';
import { colors } from '@/theme';

/** Round zodiac chip with its name; selected = navy fill and gold ring, a gold dot marks the Moon sign. */
export function SignChip({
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
        <ZodiacGlyph sign={sign} size={22} color={selected ? colors.gold : colors.nightRaised} />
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
        <SectionHeader
          title={t('home.horoscopeTitle')}
          link={sign ? { pathname: '/horoscope', params: { sign } } : '/horoscope'}
          linkLabel={t('home.readMore')}
        />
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

      <Pressable
        accessibilityRole="button"
        accessibilityHint={t('home.readMore')}
        onPress={() =>
          router.push(sign ? { pathname: '/horoscope', params: { sign } } : '/horoscope')
        }
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        {sign === undefined ? (
          <View style={styles.noSign}>
            <AppText color="inkMuted">{t('horoscope.homeNoSign')}</AppText>
            <Button
              title={t('horoscope.addBirthDetails')}
              variant="secondary"
              fullWidth={false}
              onPress={() => router.push('/kundli')}
            />
          </View>
        ) : text ? (
          <SerifText size={15.5} numberOfLines={3} style={styles.text}>
            {text}
          </SerifText>
        ) : query.data !== undefined || query.isError ? (
          <AppText color="inkMuted">
            {t('horoscope.notPublished', { sign: t(`astro.sign.${sign}`) })}
          </AppText>
        ) : (
          <ActivityIndicator color={colors.goldDeep} />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 22 },
  pad: { paddingHorizontal: 20 },
  chips: { gap: 8, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 },
  chip: { width: 54, alignItems: 'center', gap: 4 },
  circle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleOn: {
    backgroundColor: colors.night,
    borderWidth: 2,
    borderColor: colors.gold,
    boxShadow: '0 4px 12px rgba(16,21,43,0.22), 0 0 0 3px rgba(214,174,104,0.16)',
  },
  circleOff: { backgroundColor: colors.surface, borderWidth: 1, borderColor: '#E2DCCD' },
  mineDot: {
    position: 'absolute',
    top: 0,
    right: 1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.ivory,
  },
  chipLabel: { fontSize: 11 },
  card: {
    marginTop: 8,
    marginHorizontal: 20,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  noSign: { gap: 12, alignItems: 'flex-start' },
  text: { lineHeight: 23 },
  pressed: { opacity: 0.75 },
});
