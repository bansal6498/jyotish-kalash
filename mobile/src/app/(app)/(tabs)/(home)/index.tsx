import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Screen } from '@/components/Screen';
import { useDailyHoroscopes, usePanchang } from '@/features/astrology/api';
import { tithiKey } from '@/features/astrology/labels';
import { wallTime } from '@/features/astrology/types';
import { useMoonSign } from '@/features/astrology/useMoonSign';
import { useEffectivePanchangPlace } from '@/features/astrology/usePanchangPlace';
import { useMe } from '@/features/me/api';
import { toIsoDate, todayIst } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme';

function greetingKey(hour: number) {
  if (hour < 12) return 'home.greetingMorning' as const;
  if (hour < 17) return 'home.greetingAfternoon' as const;
  return 'home.greetingEvening' as const;
}

function FeatureCard({
  icon,
  title,
  body,
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  body: string;
  onPress: () => void;
}) {
  return (
    <Card onPress={onPress} accessibilityLabel={title}>
      <View style={styles.cardTitle}>
        <Ionicons name={icon} size={22} color={colors.primary} />
        <AppText variant="heading" style={styles.flex}>
          {title}
        </AppText>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </View>
      <AppText color="textMuted">{body}</AppText>
    </Card>
  );
}

/** Today's Panchang for the chosen city (or the primary birth place). */
function PanchangCard() {
  const { t } = useTranslation();
  const { place } = useEffectivePanchangPlace();
  const query = usePanchang(toIsoDate(new Date()), place);
  const p = query.data;
  const title = t('home.panchangTitle');
  return (
    <Card onPress={() => router.push('/panchang')} accessibilityLabel={title}>
      <View style={styles.cardTitle}>
        <Ionicons name="sunny-outline" size={22} color={colors.primary} />
        <AppText variant="heading" style={styles.flex}>
          {title}
        </AppText>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </View>
      {place === null ? (
        <AppText color="textMuted">{t('panchang.homeSetPlace')}</AppText>
      ) : p ? (
        <>
          <AppText weight="medium">
            {t('panchang.homeSummary', {
              tithi: `${t(`astro.tithi.${tithiKey(p.tithi.number)}`)}, ${t(`astro.paksha.${p.paksha}`)}`,
              nakshatra: t(`astro.nakshatra.${p.nakshatra.nakshatra}`),
            })}
          </AppText>
          <AppText variant="caption" color="textMuted">
            {`${t('panchang.sunrise')} ${wallTime(p.sunrise)} · ${t('panchang.sunset')} ${wallTime(p.sunset)}`}
          </AppText>
          <AppText variant="caption" color="textMuted">
            {t('panchang.homeRahu', {
              range: t('panchang.range', {
                from: wallTime(p.rahuKaal.start),
                to: wallTime(p.rahuKaal.end),
              }),
            })}
          </AppText>
        </>
      ) : query.isError ? (
        <AppText color="textMuted">{errorMessage(query.error, t)}</AppText>
      ) : (
        <ActivityIndicator color={colors.primary} />
      )}
    </Card>
  );
}

/** Today's horoscope for the user's Moon sign. */
function HoroscopeCard() {
  const { t, i18n } = useTranslation();
  const moonSign = useMoonSign();
  const query = useDailyHoroscopes(todayIst());
  const entry = moonSign ? query.data?.find((h) => h.sign === moonSign) : undefined;
  const text = entry?.available ? (i18n.language === 'hi' ? entry.textHi : entry.textEn) : null;
  const title = moonSign
    ? t('horoscope.homeTitle', { sign: t(`astro.sign.${moonSign}`) })
    : t('home.horoscopeTitle');
  return (
    <Card
      onPress={() =>
        router.push(
          moonSign ? { pathname: '/horoscope', params: { sign: moonSign } } : '/horoscope',
        )
      }
      accessibilityLabel={title}
    >
      <View style={styles.cardTitle}>
        <Ionicons name="star-outline" size={22} color={colors.primary} />
        <AppText variant="heading" style={styles.flex}>
          {title}
        </AppText>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </View>
      {moonSign === undefined ? (
        <AppText color="textMuted">{t('horoscope.homeNoSign')}</AppText>
      ) : text ? (
        <AppText numberOfLines={4}>{text}</AppText>
      ) : query.data !== undefined ? (
        <AppText color="textMuted">
          {t('horoscope.notPublished', { sign: t(`astro.sign.${moonSign}`) })}
        </AppText>
      ) : (
        <ActivityIndicator color={colors.primary} />
      )}
    </Card>
  );
}

export default function HomeScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const firstName = me.data?.name?.split(' ')[0];

  return (
    <Screen edges={['top']} refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <AppText variant="title">
        {firstName
          ? t(greetingKey(new Date().getHours()), { name: firstName })
          : t('home.greetingNoName')}
      </AppText>

      <PanchangCard />
      <HoroscopeCard />

      <Card tone="primary">
        <AppText variant="heading" color="secondary">
          {t('home.consultTitle')}
        </AppText>
        <AppText>{t('home.consultBody')}</AppText>
        <Button title={t('home.consultCta')} onPress={() => router.navigate('/consult')} />
      </Card>

      <FeatureCard
        icon="planet-outline"
        title={t('home.kundliTitle')}
        body={t('home.kundliBody')}
        onPress={() => router.navigate('/kundli')}
      />
      <FeatureCard
        icon="heart-outline"
        title={t('home.matchingTitle')}
        body={t('home.matchingBody')}
        onPress={() => router.navigate('/matching')}
      />

      <View style={styles.tiles}>
        <Card
          style={styles.tile}
          onPress={() => router.navigate('/shop')}
          accessibilityLabel={t('home.shopTile')}
        >
          <Ionicons name="diamond-outline" size={28} color={colors.primary} />
          <AppText variant="heading">{t('home.shopTile')}</AppText>
          <AppText variant="caption" color="textMuted">
            {t('home.shopTileBody')}
          </AppText>
        </Card>
        <Card style={styles.tile} accessibilityLabel={t('home.poojaTile')}>
          <Ionicons name="flame-outline" size={28} color={colors.primary} />
          <AppText variant="heading">{t('home.poojaTile')}</AppText>
          <AppText variant="caption" color="textMuted">
            {t('home.poojaTileBody')}
          </AppText>
          <AppText variant="caption" color="secondary">
            {t('common.comingSoon')}
          </AppText>
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cardTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tiles: { flexDirection: 'row', gap: spacing.md },
  tile: { flex: 1 },
});
