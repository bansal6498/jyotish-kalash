import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { Controller, useFieldArray, useForm, useWatch, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { z } from 'zod';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChipGroup } from '@/components/ChipGroup';
import { DateField, TimeField } from '@/components/DateTimeFields';
import { useFieldError, type ValidationMessage } from '@/components/formErrors';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { SelectField } from '@/components/SelectField';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { useBirthProfiles, type BirthProfile } from '@/features/birth-profiles/api';
import { formatRupees } from '@/features/consultations/format';
import { SectionTitle } from '@/features/home/ui';
import { usePaymentOutcomeToast } from '@/features/payments/ui';
import { usePayment } from '@/features/payments/usePayment';
import { advanceAmount, useCreateBooking, usePooja, type Pooja } from '@/features/pooja/api';
import { fromIsoDate, toIsoDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

const SANKALP_MAX = 500;
const required = 'validation.required' satisfies ValidationMessage;
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1, required)
    .max(max, 'validation.tooLong' satisfies ValidationMessage);

const participantForm = z.object({
  name: text(100),
  dateOfBirth: z
    .string()
    .nullable()
    .refine((v) => v !== null, 'validation.dateRequired'),
  birthTime: z
    .string()
    .nullable()
    .refine((v) => v !== null, 'validation.birthTimeRequired' satisfies ValidationMessage),
  birthPlace: z
    .string()
    .trim()
    .min(1, 'validation.birthPlaceRequired' satisfies ValidationMessage)
    .max(150, 'validation.tooLong'),
  fatherName: text(100),
  grandfatherName: text(100),
  gotra: text(60),
});

const formSchema = z.object({
  participants: z.array(participantForm).min(1),
  sankalpText: z.string().max(SANKALP_MAX, 'validation.tooLong'),
  preferredDate: z.string().nullable(),
  payAdvance: z.boolean(),
});
type FormValues = z.input<typeof formSchema>;
type FormOutput = z.output<typeof formSchema>;
type ParticipantKey = keyof FormValues['participants'][number];

/** The form path of one participant's field, e.g. participants.1.gotra. */
function participantPath<K extends ParticipantKey>(index: number, key: K) {
  return ['participants', index, key].join('.') as `participants.${number}.${K}`;
}

const emptyParticipant = (): FormValues['participants'][number] => ({
  name: '',
  dateOfBirth: null,
  birthTime: null,
  birthPlace: '',
  fatherName: '',
  grandfatherName: '',
  gotra: '',
});

/** Today plus some days, as YYYY-MM-DD on the device's calendar (IST for our users). */
function daysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

export default function BookPoojaScreen() {
  const { id, placeId } = useLocalSearchParams<{ id: string; placeId: string }>();
  const { t } = useTranslation();
  const query = usePooja(id);
  const header = <NavyHeader title={t('pooja.book.title')} />;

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
  return <BookingForm pooja={query.data} placeId={placeId} header={header} />;
}

function BookingForm({
  pooja,
  placeId,
  header,
}: {
  pooja: Pooja;
  placeId: string;
  header: React.ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const hi = lang === 'hi';
  const fieldError = useFieldError();
  const create = useCreateBooking();
  const payment = usePayment('pooja');
  const showOutcome = usePaymentOutcomeToast();
  const profiles = useBirthProfiles();
  const place = pooja.places.find((p) => p.id === placeId) ?? pooja.places[0];
  const minDate = daysFromToday(pooja.minDaysAhead);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<FormValues, unknown, FormOutput>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      participants: [emptyParticipant()],
      sankalpText: '',
      preferredDate: null,
      payAdvance: false,
    },
  });
  const participants = useFieldArray({ control, name: 'participants' });
  const payAdvance = useWatch({ control, name: 'payAdvance' });
  const preferredDate = useWatch({ control, name: 'preferredDate' });

  if (!place) return null;
  const price = place.pricePaise;
  const advance = advanceAmount(price, pooja.advancePercent);
  const dueNow = pooja.advanceEnabled && payAdvance ? advance : price;
  const busy = create.isPending || payment.paying;

  const fillFrom = (index: number, profile: BirthProfile) => {
    const opts = { shouldValidate: true } as const;
    setValue(participantPath(index, 'name'), profile.name, opts);
    setValue(participantPath(index, 'dateOfBirth'), profile.birthDate, opts);
    if (profile.birthTime) setValue(participantPath(index, 'birthTime'), profile.birthTime, opts);
    setValue(participantPath(index, 'birthPlace'), profile.placeName, opts);
  };

  const submit = handleSubmit((v) => {
    create.mutate(
      {
        poojaId: pooja.id,
        placeId: place.id,
        participants: v.participants.map((p) => ({
          name: p.name.trim(),
          dateOfBirth: p.dateOfBirth,
          birthTime: p.birthTime.slice(0, 5),
          birthPlace: p.birthPlace.trim(),
          fatherName: p.fatherName.trim(),
          grandfatherName: p.grandfatherName.trim(),
          gotra: p.gotra.trim(),
        })),
        sankalpText: v.sankalpText.trim() || null,
        preferredDate: v.preferredDate,
        payAdvance: pooja.advanceEnabled && v.payAdvance,
      },
      {
        onSuccess: (booking) => {
          const open = () =>
            router.replace({
              pathname: '/pooja/bookings/[id]',
              params: { id: booking.id, placed: '1' },
            });
          // Pay straight away; whatever happens, the booking screen shows where it stands and
          // offers to pay again while it can.
          payment
            .pay(booking.id)
            .then(showOutcome)
            .catch((error: unknown) => showToast(errorMessage(error, t), 'error'))
            .finally(open);
        },
        onError: (error) => showToast(errorMessage(error, t), 'error'),
      },
    );
  });

  return (
    <Screen
      header={header}
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      footer={
        <Button
          title={t('pooja.book.pay', { amount: formatRupees(dueNow, lang) })}
          loading={busy}
          onPress={() => void submit()}
        />
      }
    >
      <View style={styles.body}>
        <View style={styles.summary}>
          <AppText weight="bold" color="ink">
            {hi ? pooja.nameHi : pooja.nameEn}
          </AppText>
          <AppText size={14} color="inkMuted">
            {hi ? place.nameHi : place.nameEn}
          </AppText>
          <AppText size={16} weight="bold" color="goldDeep">
            {formatRupees(price, lang)}
          </AppText>
        </View>

        <SectionTitle>{t('pooja.book.participants')}</SectionTitle>
        <AppText size={13} color="inkMuted">
          {t('pooja.book.participantsHint', { count: pooja.maxParticipants })}
        </AppText>
        {participants.fields.map((field, index) => (
          <ParticipantCard
            key={field.id}
            index={index}
            control={control}
            errors={errors.participants?.[index]}
            fieldError={fieldError}
            profiles={profiles.data ?? []}
            onFill={(profile) => fillFrom(index, profile)}
            onRemove={participants.fields.length > 1 ? () => participants.remove(index) : undefined}
          />
        ))}
        {participants.fields.length < pooja.maxParticipants && (
          <Button
            title={t('pooja.book.addParticipant')}
            variant="secondary"
            onPress={() => participants.append(emptyParticipant())}
          />
        )}

        <SectionTitle>{t('pooja.book.details')}</SectionTitle>
        <Controller
          control={control}
          name="sankalpText"
          render={({ field }) => (
            <TextField
              label={t('pooja.book.sankalp')}
              optionalLabel={t('common.optional')}
              hint={t('pooja.book.sankalpHint')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              maxLength={SANKALP_MAX}
              multiline
              numberOfLines={3}
              style={styles.multiline}
              error={fieldError(errors.sankalpText)}
            />
          )}
        />
        <Controller
          control={control}
          name="preferredDate"
          render={({ field }) => (
            <DateField
              label={t('pooja.book.preferredDate')}
              placeholder={t('pooja.book.anyDate')}
              value={field.value}
              onChange={field.onChange}
              minimumDate={fromIsoDate(minDate)}
              initialDate={fromIsoDate(minDate)}
            />
          )}
        />
        <View style={styles.dateHint}>
          <AppText size={12} color="inkMuted" style={styles.flex}>
            {t('pooja.book.preferredHint', { days: pooja.minDaysAhead })}
          </AppText>
          {preferredDate && (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setValue('preferredDate', null)}
            >
              <AppText size={13} weight="bold" color="primary">
                {t('pooja.book.clearDate')}
              </AppText>
            </Pressable>
          )}
        </View>

        {pooja.advanceEnabled && (
          <Controller
            control={control}
            name="payAdvance"
            render={({ field }) => (
              <ChipGroup
                label={t('pooja.book.payment')}
                options={[
                  {
                    value: 'full',
                    label: t('pooja.book.payFull', { amount: formatRupees(price, lang) }),
                  },
                  {
                    value: 'advance',
                    label: t('pooja.book.payAdvance', { amount: formatRupees(advance, lang) }),
                  },
                ]}
                value={field.value ? 'advance' : 'full'}
                onChange={(v) => field.onChange(v === 'advance')}
              />
            )}
          />
        )}
        {pooja.advanceEnabled && payAdvance && (
          <AppText size={13} color="inkMuted">
            {t('pooja.book.balanceNote', { amount: formatRupees(price - advance, lang) })}
          </AppText>
        )}
        <AppText size={12} color="inkMuted">
          {t('pooja.cancelPolicy', { percent: pooja.cancellationFeePercent })}
        </AppText>
      </View>
    </Screen>
  );
}

type ParticipantErrors =
  | Partial<Record<keyof FormValues['participants'][number], { message?: string | undefined }>>
  | undefined;

function ParticipantCard({
  index,
  control,
  errors,
  fieldError,
  profiles,
  onFill,
  onRemove,
}: {
  index: number;
  control: Control<FormValues, unknown, FormOutput>;
  errors: ParticipantErrors;
  fieldError: ReturnType<typeof useFieldError>;
  profiles: BirthProfile[];
  onFill: (profile: BirthProfile) => void;
  onRemove: (() => void) | undefined;
}) {
  const { t } = useTranslation();

  const textField = (
    key: 'name' | 'birthPlace' | 'fatherName' | 'grandfatherName' | 'gotra',
    label: string,
    maxLength: number,
  ) => (
    <Controller
      control={control}
      name={participantPath(index, key)}
      render={({ field }) => (
        <TextField
          label={label}
          value={field.value}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          autoCapitalize="words"
          maxLength={maxLength}
          error={fieldError(errors?.[key])}
        />
      )}
    />
  );

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <AppText weight="bold" color="ink" style={styles.flex}>
          {t('pooja.book.participantN', { n: index + 1 })}
        </AppText>
        {onRemove && (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={onRemove}>
            <AppText size={13} weight="bold" color="error">
              {t('pooja.book.remove')}
            </AppText>
          </Pressable>
        )}
      </View>
      {profiles.length > 0 && (
        <SelectField
          label={t('pooja.book.fillFrom')}
          placeholder={t('pooja.book.fillFromPlaceholder')}
          options={profiles.map((p) => ({ value: p.id, label: p.name }))}
          value={undefined}
          onChange={(id) => {
            const profile = profiles.find((p) => p.id === id);
            if (profile) onFill(profile);
          }}
        />
      )}
      {textField('name', t('pooja.book.name'), 100)}
      <Controller
        control={control}
        name={participantPath(index, 'dateOfBirth')}
        render={({ field }) => (
          <DateField
            label={t('pooja.book.dateOfBirth')}
            value={field.value}
            onChange={field.onChange}
            maximumDate={new Date()}
            error={fieldError(errors?.dateOfBirth)}
          />
        )}
      />
      <Controller
        control={control}
        name={participantPath(index, 'birthTime')}
        render={({ field }) => (
          <TimeField
            label={t('pooja.book.birthTime')}
            value={field.value}
            onChange={field.onChange}
            error={fieldError(errors?.birthTime)}
          />
        )}
      />
      {textField('birthPlace', t('pooja.book.birthPlace'), 150)}
      {textField('fatherName', t('pooja.book.fatherName'), 100)}
      {textField('grandfatherName', t('pooja.book.grandfatherName'), 100)}
      {textField('gotra', t('pooja.book.gotra'), 60)}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  summary: {
    gap: 2,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.goldWash,
  },
  card: {
    gap: 12,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  dateHint: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: -4 },
});
