import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { NAVY_HEADER_RADIUS, NavyHeader, NavyIconButton } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import {
  useConsultationCatalog,
  type ConsultationCatalog,
  type ConsultationType,
} from '@/features/consultations/api';
import { formatRupees } from '@/features/consultations/format';
import { AstrologerCard, ModeIcon } from '@/features/consultations/ui';
import { SectionTitle } from '@/features/home/ui';
import { errorMessage } from '@/lib/errors';
import { useSignedIn } from '@/stores/session';
import { WishlistHeart } from '@/features/wishlist/ui';
import { colors } from '@/theme';

export default function ConsultScreen() {
  const { t } = useTranslation();
  const catalog = useConsultationCatalog();
  const signedIn = useSignedIn();

  const header = (
    <NavyHeader
      title={t('consult.title')}
      subtitle={t('consult.subtitle')}
      back={false}
      right={
        signedIn ? (
          <NavyIconButton
            icon="calendar-outline"
            label={t('consult.myTitle')}
            onPress={() => router.push('/consult/my')}
          />
        ) : undefined
      }
    />
  );

  if (catalog.data === undefined) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
        {catalog.isError ? (
          <ErrorState
            message={errorMessage(catalog.error, t)}
            onRetry={() => void catalog.refetch()}
          />
        ) : (
          <LoadingState />
        )}
      </Screen>
    );
  }

  const { astrologer, types, rules } = catalog.data;
  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      refreshing={catalog.isRefetching}
      onRefresh={() => void catalog.refetch()}
    >
      <View style={styles.body}>
        {astrologer && <AstrologerCard astrologer={astrologer} />}

        <SectionTitle>{t('consult.chooseType')}</SectionTitle>
        {types.length === 0 ? (
          <EmptyState icon="videocam-outline" title={t('consult.noTypes')} />
        ) : (
          types.map((type) => (
            <TypeCard
              key={type.id}
              type={type}
              onPress={() =>
                router.push({ pathname: '/consult/book/[typeId]', params: { typeId: type.id } })
              }
            />
          ))
        )}

        {rules && <RulesCard rules={rules} />}

        {signedIn && (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/consult/my')}
            style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
          >
            <Ionicons name="calendar-outline" size={20} color={colors.goldDeep} />
            <AppText weight="bold" color="ink" style={styles.flex}>
              {t('consult.myTitle')}
            </AppText>
            <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
          </Pressable>
        )}
      </View>
    </Screen>
  );
}

function TypeCard({ type, onPress }: { type: ConsultationType; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const name = i18n.language === 'hi' ? type.nameHi : type.nameEn;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${t('consult.minutes', { count: type.durationMinutes })}, ${formatRupees(type.pricePaise, i18n.language)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.type, pressed && styles.pressed]}
    >
      <View style={styles.typeIcon}>
        <ModeIcon mode={type.mode} color={colors.gold} />
      </View>
      <View style={styles.flex}>
        <AppText weight="bold" color="ink" numberOfLines={2}>
          {name}
        </AppText>
        <AppText size={13} color="inkMuted">
          {`${t('consult.minutes', { count: type.durationMinutes })} · ${t(`consult.mode.${type.mode}`)}`}
        </AppText>
      </View>
      <WishlistHeart kind="consultation" itemId={type.id} />
      <View style={styles.price}>
        <AppText weight="bold" color="goldDeep">
          {formatRupees(type.pricePaise, i18n.language)}
        </AppText>
        <AppText size={12} weight="bold" color="ink">
          {`${t('consult.book')} →`}
        </AppText>
      </View>
    </Pressable>
  );
}

function RulesCard({ rules }: { rules: NonNullable<ConsultationCatalog['rules']> }) {
  const { t } = useTranslation();
  const lines = [
    t('consult.rules.meet'),
    t('consult.rules.notice', { count: rules.minNoticeHours }),
    t('consult.rules.cancel', { count: rules.cancelBeforeHours }),
    rules.maxReschedules > 0
      ? t('consult.rules.reschedule', {
          count: rules.maxReschedules,
          hours: rules.rescheduleBeforeHours,
        })
      : t('consult.rules.noReschedule'),
  ];
  return (
    <View style={styles.rules}>
      <AppText weight="bold" color="ink">
        {t('consult.rules.title')}
      </AppText>
      {lines.map((line) => (
        <View key={line} style={styles.ruleRow}>
          <Ionicons name="checkmark-circle" size={16} color={colors.goldDeep} />
          <AppText size={14} color="inkMuted" style={styles.flex}>
            {line}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  type: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  typeIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.night,
    alignItems: 'center',
    justifyContent: 'center',
  },
  price: { alignItems: 'flex-end', gap: 2 },
  rules: {
    gap: 8,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.35)',
  },
  ruleRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
});
