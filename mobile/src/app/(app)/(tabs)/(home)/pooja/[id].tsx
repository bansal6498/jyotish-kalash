import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { SelectField } from '@/components/SelectField';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { formatRupees } from '@/features/consultations/format';
import { SectionTitle } from '@/features/home/ui';
import { usePooja, type Pooja } from '@/features/pooja/api';
import { PoojaImage } from '@/features/pooja/ui';
import { errorMessage } from '@/lib/errors';
import { usePreferences } from '@/stores/preferences';
import { WishlistHeaderButton } from '@/features/wishlist/ui';
import { useSignedIn } from '@/stores/session';
import { colors } from '@/theme';

export default function PoojaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const query = usePooja(id);
  const header = (
    <NavyHeader
      title={t('pooja.detailTitle')}
      right={<WishlistHeaderButton kind="pooja" itemId={id} />}
    />
  );

  if (query.data === undefined) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
        {query.isError ? (
          <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }
  return (
    <PoojaDetail
      pooja={query.data}
      header={header}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    />
  );
}

function PoojaDetail({
  pooja,
  header,
  refreshing,
  onRefresh,
}: {
  pooja: Pooja;
  header: React.ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const hi = lang === 'hi';
  const signedIn = useSignedIn();
  const logIn = usePreferences((s) => s.setGuest);
  const [choice, setChoice] = useState<string | undefined>(undefined);
  const placeId =
    pooja.places.find((p) => p.id === choice)?.id ??
    (pooja.places.length === 1 ? pooja.places[0]?.id : undefined);
  const place = pooja.places.find((p) => p.id === placeId);
  const description = hi ? pooja.descriptionHi : pooja.descriptionEn;
  const benefits = hi ? pooja.benefitsHi : pooja.benefitsEn;
  const duration = hi ? pooja.durationHi : pooja.durationEn;
  const prices = pooja.places.map((p) => p.pricePaise);
  const lowest = Math.min(...prices);
  const priceLine = place
    ? formatRupees(place.pricePaise, lang)
    : lowest === Math.max(...prices)
      ? formatRupees(lowest, lang)
      : t('pooja.fromPrice', { price: formatRupees(lowest, lang) });

  const footer = !signedIn ? (
    <Button title={t('pooja.logInToBook')} onPress={() => logIn(false)} />
  ) : (
    <Button
      title={place ? t('pooja.bookFor', { price: priceLine }) : t('pooja.choosePlaceFirst')}
      disabled={!place}
      onPress={() => {
        if (place)
          router.push({
            pathname: '/pooja/book/[id]',
            params: { id: pooja.id, placeId: place.id },
          });
      }}
    />
  );

  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      footer={footer}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      <View style={styles.body}>
        <View style={styles.hero}>
          <PoojaImage uri={pooja.imageUrl} size={96} />
          <View style={styles.flex}>
            <AppText size={20} weight="bold" color="ink" accessibilityRole="header">
              {hi ? pooja.nameHi : pooja.nameEn}
            </AppText>
            {duration && (
              <AppText size={14} color="inkMuted">
                {duration}
              </AppText>
            )}
            <AppText size={18} weight="bold" color="goldDeep">
              {priceLine}
            </AppText>
          </View>
        </View>

        <SelectField
          label={t('pooja.place')}
          placeholder={t('pooja.choosePlace')}
          options={pooja.places.map((p) => ({
            value: p.id,
            label: `${hi ? p.nameHi : p.nameEn} · ${formatRupees(p.pricePaise, lang)}`,
          }))}
          value={placeId}
          onChange={setChoice}
        />

        <View style={styles.note}>
          <Ionicons name="calendar-outline" size={20} color={colors.goldDeep} />
          <AppText size={14} color="ink" style={styles.flex}>
            {t('pooja.dateNote', { days: pooja.minDaysAhead })}
          </AppText>
        </View>

        {description && (
          <>
            <SectionTitle>{t('pooja.about')}</SectionTitle>
            <AppText color="ink">{description}</AppText>
          </>
        )}
        {benefits && (
          <>
            <SectionTitle>{t('pooja.benefits')}</SectionTitle>
            <AppText color="ink">{benefits}</AppText>
          </>
        )}

        <SectionTitle>{t('pooja.howItWorks')}</SectionTitle>
        <View style={styles.card}>
          <AppText size={14} color="ink">
            {t('pooja.step1', { count: pooja.maxParticipants })}
          </AppText>
          <AppText size={14} color="ink">
            {pooja.advanceEnabled
              ? t('pooja.step2Advance', { percent: pooja.advancePercent })
              : t('pooja.step2Full')}
          </AppText>
          <AppText size={14} color="ink">
            {t('pooja.step3')}
          </AppText>
          <AppText size={14} color="ink">
            {t('pooja.step4')}
          </AppText>
        </View>
        <AppText size={12} color="inkMuted">
          {t('pooja.cancelPolicy', { percent: pooja.cancellationFeePercent })}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  hero: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.goldWash,
  },
  card: {
    gap: 8,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
});
