import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useDailyHoroscopes } from '@/features/astrology/api';
import { ZODIAC_SIGNS, type ZodiacSign } from '@/features/astrology/types';
import { useMoonSign } from '@/features/astrology/useMoonSign';
import { formatDisplayDate, todayIst } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { colors, radius, spacing, touchTarget } from '@/theme';

const isSign = (v: unknown): v is ZodiacSign =>
  typeof v === 'string' && (ZODIAC_SIGNS as readonly string[]).includes(v);

export default function HoroscopeScreen() {
  const { t, i18n } = useTranslation();
  const params = useLocalSearchParams<{ sign?: string }>();
  const moonSign = useMoonSign();
  const [chosen, setChosen] = useState<ZodiacSign | undefined>(
    isSign(params.sign) ? params.sign : undefined,
  );
  const sign = chosen ?? moonSign ?? 'aries';
  const date = todayIst();
  const query = useDailyHoroscopes(date);
  const entry = query.data?.find((h) => h.sign === sign);
  const text = entry?.available ? (i18n.language === 'hi' ? entry.textHi : entry.textEn) : null;

  return (
    <Screen
      header={<Header title={t('horoscope.title')} />}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      <AppText variant="label" color="textMuted">
        {t('horoscope.date', { date: formatDisplayDate(date, i18n.language) })}
      </AppText>

      <View
        style={styles.grid}
        accessibilityRole="radiogroup"
        accessibilityLabel={t('horoscope.chooseSign')}
      >
        {ZODIAC_SIGNS.map((s) => {
          const selected = s === sign;
          return (
            <Pressable
              key={s}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setChosen(s)}
              style={[styles.cell, selected && styles.selected]}
            >
              <AppText
                variant="label"
                align="center"
                color={selected ? 'textOnPrimary' : 'text'}
                numberOfLines={1}
              >
                {t(`astro.sign.${s}`)}
              </AppText>
              {s === moonSign && (
                <AppText
                  variant="caption"
                  align="center"
                  color={selected ? 'textOnPrimary' : 'primary'}
                  numberOfLines={1}
                >
                  {t('horoscope.yourSign')}
                </AppText>
              )}
            </Pressable>
          );
        })}
      </View>

      <Card>
        <AppText variant="heading" accessibilityRole="header">
          {t(`astro.sign.${sign}`)}
        </AppText>
        {query.data === undefined ? (
          query.isError ? (
            <ErrorState
              message={errorMessage(query.error, t)}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <LoadingState />
          )
        ) : text ? (
          <AppText>{text}</AppText>
        ) : (
          <AppText color="textMuted">
            {t('horoscope.notPublished', { sign: t(`astro.sign.${sign}`) })}
          </AppText>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: {
    width: '31.5%',
    minHeight: touchTarget + spacing.md,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
});
