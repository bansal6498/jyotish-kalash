import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChipGroup } from '@/components/ChipGroup';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import {
  useConsultationCatalog,
  useCreateBooking,
  useSlots,
  type ConsultationType,
} from '@/features/consultations/api';
import { formatLongDate, formatRupees, formatSlotTime } from '@/features/consultations/format';
import { SlotPicker } from '@/features/consultations/ui';
import { SectionTitle } from '@/features/home/ui';
import { usePayment } from '@/features/payments/usePayment';
import { usePaymentOutcomeToast } from '@/features/payments/ui';
import { ApiError } from '@/lib/api';
import { formatDisplayDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { usePreferences } from '@/stores/preferences';
import { useSignedIn } from '@/stores/session';
import { colors } from '@/theme';

const QUESTION_MAX = 1000;
const NO_PROFILE = 'none';

export default function BookConsultationScreen() {
  const { t } = useTranslation();
  const { typeId } = useLocalSearchParams<{ typeId: string }>();
  const catalog = useConsultationCatalog();
  const type = catalog.data?.types.find((x) => x.id === typeId);
  const header = <NavyHeader title={t('consult.bookTitle')} />;

  if (!type) {
    return (
      <Screen header={header} scroll={false} edges={[]}>
        {catalog.isError ? (
          <ErrorState
            message={errorMessage(catalog.error, t)}
            onRetry={() => void catalog.refetch()}
          />
        ) : catalog.isPending ? (
          <LoadingState />
        ) : (
          <EmptyState icon="alert-circle-outline" title={t('consult.typeGone')} />
        )}
      </Screen>
    );
  }
  return <BookingForm type={type} header={header} />;
}

function BookingForm({ type, header }: { type: ConsultationType; header: ReactNode }) {
  const { t, i18n } = useTranslation();
  const signedIn = useSignedIn();
  const logIn = usePreferences((s) => s.setGuest);
  const slots = useSlots(type.id);
  const profiles = useBirthProfiles();
  const create = useCreateBooking();
  const payment = usePayment('consultation');
  const showOutcome = usePaymentOutcomeToast();

  const [startAt, setStartAt] = useState<string | null>(null);
  const primary = profiles.data?.find((p) => p.isPrimary) ?? profiles.data?.[0];
  const [profileChoice, setProfileChoice] = useState<string | null>(null);
  const profileId = profileChoice ?? primary?.id ?? NO_PROFILE;
  const [question, setQuestion] = useState('');

  const name = i18n.language === 'hi' ? type.nameHi : type.nameEn;
  const slot = slots.data?.flatMap((d) => d.slots).find((s) => s.startAt === startAt);

  const submit = () => {
    if (!slot) return;
    create.mutate(
      {
        typeId: type.id,
        startAt: slot.startAt,
        birthProfileId: profileId === NO_PROFILE ? null : profileId,
        question: question.trim() || null,
      },
      {
        onSuccess: (booking) => {
          const open = () =>
            router.replace({ pathname: '/consult/[id]', params: { id: booking.id } });
          if (booking.status !== 'pendingPayment') {
            showToast(t('consult.booked'));
            open();
            return;
          }
          // The slot is held now; pay straight away. Whatever happens, the booking screen
          // shows where it stands (and offers to pay again while the hold lasts).
          payment
            .pay(booking.id)
            .then((outcome) => showOutcome(outcome))
            .catch((error: unknown) => showToast(errorMessage(error, t), 'error'))
            .finally(open);
        },
        onError: (error) => {
          showToast(errorMessage(error, t), 'error');
          if (error instanceof ApiError && error.code === 'consultation.slot_unavailable') {
            setStartAt(null);
            void slots.refetch();
          }
        },
      },
    );
  };

  const footer = signedIn ? (
    <Button
      title={
        slot
          ? t('consult.bookAndPay', { amount: formatRupees(type.pricePaise, i18n.language) })
          : t('consult.pickTimeFirst')
      }
      disabled={!slot}
      loading={create.isPending || payment.paying}
      onPress={submit}
    />
  ) : (
    <Button title={t('consult.logInToBook')} onPress={() => logIn(false)} />
  );

  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      footer={footer}
      refreshing={slots.isRefetching}
      onRefresh={() => void slots.refetch()}
    >
      <View style={styles.body}>
        <View style={styles.summary}>
          <AppText weight="bold" color="ink">
            {name}
          </AppText>
          <AppText size={14} color="inkMuted">
            {`${t('consult.minutes', { count: type.durationMinutes })} · ${t(`consult.mode.${type.mode}`)} · ${formatRupees(type.pricePaise, i18n.language)}`}
          </AppText>
        </View>

        <SectionTitle>{t('consult.step.time')}</SectionTitle>
        {slots.data === undefined ? (
          slots.isError ? (
            <ErrorState
              message={errorMessage(slots.error, t)}
              onRetry={() => void slots.refetch()}
            />
          ) : (
            <LoadingState />
          )
        ) : (
          <SlotPicker days={slots.data} value={startAt} onChange={setStartAt} />
        )}

        {signedIn && (
          <>
            <SectionTitle>{t('consult.step.profile')}</SectionTitle>
            <ChipGroup
              label={t('consult.profileHint')}
              options={[
                ...(profiles.data ?? []).map((p, _, all) => ({
                  value: p.id,
                  // Same name twice (e.g. two saved Kundlis of one person): add the birth date.
                  label:
                    all.filter((o) => o.name === p.name).length > 1
                      ? `${p.name} · ${formatDisplayDate(p.birthDate, i18n.language)}`
                      : p.name,
                })),
                { value: NO_PROFILE, label: t('consult.noProfile') },
              ]}
              value={profileId}
              onChange={setProfileChoice}
            />

            <SectionTitle>{t('consult.step.question')}</SectionTitle>
            <TextField
              label={t('consult.questionLabel')}
              optionalLabel={t('common.optional')}
              hint={t('consult.questionHint', { count: QUESTION_MAX - question.length })}
              value={question}
              onChangeText={setQuestion}
              maxLength={QUESTION_MAX}
              multiline
              numberOfLines={4}
              style={styles.question}
            />
          </>
        )}

        {slot && (
          <View style={styles.review}>
            <AppText weight="bold" color="ink">
              {t('consult.step.review')}
            </AppText>
            <ReviewRow label={t('consult.review.session')} value={name} />
            <ReviewRow
              label={t('consult.review.when')}
              value={`${formatLongDate(slot.startAt, i18n.language)}, ${formatSlotTime(slot.startAt, i18n.language)} – ${formatSlotTime(slot.endAt, i18n.language)}`}
            />
            <ReviewRow
              label={t('consult.review.price')}
              value={formatRupees(type.pricePaise, i18n.language)}
            />
            <AppText size={12} color="inkMuted">
              {t('consult.paymentNote')}
            </AppText>
          </View>
        )}
      </View>
    </Screen>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.reviewRow}>
      <AppText size={14} color="inkMuted" style={styles.reviewLabel}>
        {label}
      </AppText>
      <AppText size={14} color="ink" weight="medium" style={styles.flex}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16 },
  flex: { flex: 1, minWidth: 0 },
  summary: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
    gap: 2,
  },
  question: { minHeight: 96, textAlignVertical: 'top' },
  review: {
    gap: 8,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.35)',
  },
  reviewRow: { flexDirection: 'row', gap: 12 },
  reviewLabel: { width: 90 },
});
