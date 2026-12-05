import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { useFieldError } from '@/components/formErrors';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { showToast } from '@/components/Toast';
import { useIsOnline } from '@/components/useIsOnline';
import { useLanguage } from '@/components/useLanguage';
import { KUNDLI_PREVIEW_ID, useKundliPreview } from '@/features/astrology/api';
import { DateSheet } from '@/features/astrology/kundli-form/DateSheet';
import { FieldError, FieldLabel, PickerBox, Toggle } from '@/features/astrology/kundli-form/parts';
import { PlaceSearchModal } from '@/features/astrology/kundli-form/PlaceSearchModal';
import { TimeSheet } from '@/features/astrology/kundli-form/TimeSheet';
import {
  emptyKundliForm,
  kundliFormSchema,
  toBirthDetails,
  type KundliFormValues,
} from '@/features/astrology/kundliFormSchema';
import {
  MAX_BIRTH_PROFILES,
  useBirthProfiles,
  useSaveBirthProfile,
  type BirthProfile,
} from '@/features/birth-profiles/api';
import { findSameBirth } from '@/features/birth-profiles/sameBirth';
import { SerifText } from '@/features/home/ui';
import { GENDERS, type Gender } from '@/features/me/api';
import { ApiError } from '@/lib/api';
import { formatDisplayTime, formatShortDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { useSignedIn } from '@/stores/session';
import { colors, fontFamily, maxFontSizeMultiplier } from '@/theme';

const GENDER_ICONS: Record<Gender, ComponentProps<typeof Ionicons>['name']> = {
  male: 'male-outline',
  female: 'female-outline',
  other: 'person-outline',
};

const fromProfile = (p: BirthProfile, save: boolean): KundliFormValues => ({
  name: p.name,
  gender: p.gender,
  birthDate: p.birthDate,
  birthTime: p.timeUnknown ? null : p.birthTime,
  timeUnknown: p.timeUnknown,
  place: {
    placeName: p.placeName,
    latitude: p.latitude,
    longitude: p.longitude,
    timeZoneId: p.timeZoneId,
  },
  save,
});

/** Kundli tab: enter birth details (optionally saving them) or open a saved Kundli. Guests can't save. */
export default function KundliFormScreen() {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const signedIn = useSignedIn();
  const online = useIsOnline();
  const fieldError = useFieldError();
  const profiles = useBirthProfiles();
  const saveProfile = useSaveBirthProfile(undefined);
  const preview = useKundliPreview();
  const { control, handleSubmit, setValue, reset, formState } = useForm<KundliFormValues>({
    resolver: zodResolver(kundliFormSchema),
    defaultValues: emptyKundliForm,
  });
  const values = useWatch({ control });
  const [picked, setPicked] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'place' | 'date' | 'time' | null>(null);

  const saved = profiles.data ?? [];
  // Quick pick stays highlighted only while the form still holds that person's details.
  const pickedProfile = saved.find((p) => p.id === picked);
  const parsed = kundliFormSchema.safeParse(values);
  const selectedId =
    pickedProfile && parsed.success && findSameBirth([pickedProfile], toBirthDetails(parsed.data))
      ? pickedProfile.id
      : null;
  const atLimit = saved.length >= MAX_BIRTH_PROFILES;
  const timeUnknown = values.timeUnknown === true;

  // Progress: name, gender, place, date and time (or "time not known").
  const filled = [
    (values.name ?? '').trim().length > 0,
    values.gender !== undefined,
    values.place != null,
    values.birthDate != null,
    timeUnknown || values.birthTime != null,
  ].filter(Boolean).length;
  const total = 5;

  const openKundli = (id: string) => router.push({ pathname: '/kundli/[id]', params: { id } });

  const submit = handleSubmit(async (form) => {
    const details = toBirthDetails(form);
    try {
      // One saved Kundli per person: if these details are already saved (in any language), open it.
      const existing = findSameBirth(saved, details);
      if (existing) {
        if (existing.id !== picked) showToast(t('kundli.alreadySaved', { name: existing.name }));
        openKundli(existing.id);
      } else if (signedIn && form.save && !atLimit) {
        const created = await saveProfile.mutateAsync({
          ...details,
          isPrimary: saved.length === 0,
        });
        setPicked(created.id);
        openKundli(created.id);
      } else {
        await preview.mutateAsync(details);
        openKundli(KUNDLI_PREVIEW_ID);
      }
    } catch (error) {
      // Saved meanwhile (e.g. on another phone): our list was stale, so reload it and open that one.
      if (error instanceof ApiError && error.code === 'birth_profile.duplicate') {
        const existing = findSameBirth((await profiles.refetch()).data ?? [], details);
        if (existing) {
          openKundli(existing.id);
          return;
        }
      }
      showToast(errorMessage(error, t), 'error');
    }
  });

  const pickProfile = (profile: BirthProfile | null) => {
    setPicked(profile?.id ?? null);
    reset(profile ? fromProfile(profile, values.save ?? true) : emptyKundliForm);
  };

  const place = values.place ?? null;
  const [placeTitle, ...placeRest] = (place?.placeName ?? '').split(',').map((s) => s.trim());
  const errors = formState.errors;
  const submitting = formState.isSubmitting;

  return (
    <Screen
      headerOverlap={NAVY_HEADER_RADIUS}
      edges={[]}
      header={
        <NavyHeader
          title={t('kundli.title')}
          subtitle={t('kundliForm.subtitle')}
          back={false}
          right={
            signedIn ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('kundli.savedTitle')}
                onPress={() => router.push('/kundli/saved')}
                hitSlop={6}
                style={({ pressed }) => [styles.savedPill, pressed && styles.pressed]}
              >
                <Ionicons name="albums-outline" size={15} color={colors.gold} />
                <AppText variant="caption" weight="bold" color="gold">
                  {saved.length > 0
                    ? t('kundliForm.savedCount', { count: saved.length })
                    : t('kundli.savedShort')}
                </AppText>
              </Pressable>
            ) : undefined
          }
        >
          {signedIn && saved.length > 0 && (
            <View style={styles.quick}>
              <AppText variant="caption" weight="bold" color="gold" style={styles.eyebrow}>
                {t('kundliForm.quickPick').toUpperCase()}
              </AppText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickRow}
              >
                <QuickAvatar
                  label={t('kundliForm.new')}
                  selected={false}
                  onPress={() => pickProfile(null)}
                  isNew
                />
                {saved.map((p) => (
                  <QuickAvatar
                    key={p.id}
                    label={p.name.trim().split(/\s+/)[0] ?? p.name}
                    selected={selectedId === p.id}
                    onPress={() => pickProfile(p)}
                  />
                ))}
              </ScrollView>
            </View>
          )}
        </NavyHeader>
      }
      footer={
        <View style={styles.footer}>
          {!online && (
            <AppText variant="caption" color="warning" align="center">
              {t('offline.saveDisabled')}
            </AppText>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !online || submitting, busy: submitting }}
            disabled={!online || submitting}
            onPress={() => void submit()}
            style={({ pressed }) => [styles.cta, (pressed || !online) && styles.pressed]}
          >
            {submitting && <ActivityIndicator color={colors.night} />}
            <AppText weight="bold" color="night" size={17} numberOfLines={1}>
              {t('kundli.show')}
            </AppText>
            {!submitting && <Ionicons name="arrow-forward" size={19} color={colors.night} />}
          </Pressable>
        </View>
      }
    >
      <View style={styles.progressRow}>
        <View
          style={styles.track}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: total, now: filled }}
        >
          <View style={[styles.fill, { width: `${(filled / total) * 100}%` }]} />
        </View>
        <AppText variant="caption" weight="bold" color="inkMuted">
          {t('kundliForm.progress', { filled, total })}
        </AppText>
      </View>

      <View style={styles.card}>
        {/* Full name */}
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <View style={styles.field}>
              <FieldLabel>{t('kundliForm.fullName')}</FieldLabel>
              <View style={[styles.inputBox, fieldState.error && styles.inputError]}>
                <TextInput
                  accessibilityLabel={t('kundliForm.fullName')}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  placeholder={t('kundliForm.namePlaceholder')}
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="words"
                  autoComplete="name"
                  maxLength={100}
                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                  style={[styles.input, { fontFamily: fontFamily(language, 'bold') }]}
                />
                {field.value.trim().length > 0 && (
                  <Ionicons name="checkmark" size={20} color="#2E8B6A" />
                )}
              </View>
              <FieldError message={fieldError(fieldState.error)} />
            </View>
          )}
        />

        {/* Gender */}
        <Controller
          control={control}
          name="gender"
          render={({ field }) => (
            <View style={styles.field}>
              <FieldLabel>{t('birthProfile.gender')}</FieldLabel>
              <View style={styles.segment} accessibilityRole="radiogroup">
                {GENDERS.map((g) => {
                  const selected = field.value === g;
                  return (
                    <Pressable
                      key={g}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => field.onChange(g)}
                      style={({ pressed }) => [
                        styles.genderPill,
                        selected && styles.genderSelected,
                        pressed && !selected && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name={GENDER_ICONS[g]}
                        size={16}
                        color={selected ? colors.gold : colors.ink}
                      />
                      <AppText weight="bold" color={selected ? 'gold' : 'ink'} numberOfLines={1}>
                        {t(`profile.genders.${g}`)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        />

        {/* Place of birth */}
        <View style={styles.field}>
          <FieldLabel>{t('kundliForm.place')}</FieldLabel>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('kundliForm.place')}
            accessibilityValue={{ text: place?.placeName ?? t('kundliForm.placeEmpty') }}
            onPress={() => setSheet('place')}
            style={({ pressed }) => [
              styles.placeBox,
              errors.place && styles.inputError,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.placeIcon}>
              <Ionicons
                name={place ? 'location-outline' : 'search'}
                size={18}
                color={colors.goldDeep}
              />
            </View>
            {place ? (
              <>
                <View style={styles.flex}>
                  <AppText weight="bold" color="ink" numberOfLines={1}>
                    {placeTitle}
                  </AppText>
                  {placeRest.length > 0 && (
                    <AppText variant="caption" color="inkMuted" numberOfLines={1}>
                      {placeRest.join(', ')}
                    </AppText>
                  )}
                </View>
                <AppText variant="caption" weight="bold" color="goldDeep">
                  {t('common.change')}
                </AppText>
              </>
            ) : (
              <AppText weight="bold" color="goldDeep" style={styles.flex} numberOfLines={1}>
                {t('kundliForm.placeEmpty')}
              </AppText>
            )}
          </Pressable>
          <FieldError message={fieldError(errors.place)} />
        </View>

        {/* Date and time of birth */}
        <View style={styles.field}>
          <View style={styles.twoCol}>
            <View style={styles.col}>
              <FieldLabel>{t('kundliForm.date')}</FieldLabel>
              <PickerBox
                icon="calendar-outline"
                accessibilityLabel={t('kundliForm.date')}
                value={
                  values.birthDate ? formatShortDate(values.birthDate, i18n.language) : undefined
                }
                placeholder={t('birthProfile.selectDate')}
                highlight
                error={errors.birthDate !== undefined}
                onPress={() => setSheet('date')}
              />
            </View>
            <View style={styles.col}>
              <FieldLabel>{t('kundliForm.time')}</FieldLabel>
              <PickerBox
                icon="time-outline"
                accessibilityLabel={t('kundliForm.time')}
                value={
                  timeUnknown
                    ? t('matching.timeNotKnown')
                    : values.birthTime
                      ? formatDisplayTime(values.birthTime, i18n.language)
                      : undefined
                }
                placeholder={t('birthProfile.selectTime')}
                highlight={values.birthDate != null}
                disabled={timeUnknown}
                error={errors.birthTime !== undefined}
                onPress={() => setSheet('time')}
              />
            </View>
          </View>
          <FieldError message={fieldError(errors.birthDate) ?? fieldError(errors.birthTime)} />
          <AppText variant="caption" color="inkMuted">
            {t('kundliForm.timeTip')}
          </AppText>
        </View>

        {/* Birth time not known */}
        <Controller
          control={control}
          name="timeUnknown"
          render={({ field }) => (
            <View style={styles.unknownRow}>
              <AppText weight="bold" color="ink" style={styles.flex}>
                {t('kundliForm.timeUnknown')}
              </AppText>
              <Toggle
                label={t('kundliForm.timeUnknown')}
                value={field.value}
                onChange={(value) => {
                  field.onChange(value);
                  if (value) setValue('birthTime', null, { shouldValidate: true });
                }}
              />
            </View>
          )}
        />

        {/* Save */}
        {signedIn ? (
          <Controller
            control={control}
            name="save"
            render={({ field }) => {
              const label = atLimit
                ? t('kundli.saveLimit', { max: MAX_BIRTH_PROFILES })
                : t('kundliForm.save');
              return (
                <View style={styles.saveRow}>
                  <AppText weight="bold" color="ink" style={styles.flex}>
                    {label}
                  </AppText>
                  <Toggle
                    label={label}
                    value={field.value && !atLimit}
                    onChange={field.onChange}
                    disabled={atLimit}
                  />
                </View>
              );
            }}
          />
        ) : (
          <AppText variant="caption" color="inkMuted">
            {t('guest.kundliNotSaved')}
          </AppText>
        )}
      </View>

      <View style={styles.privacy}>
        <Ionicons name="lock-closed-outline" size={15} color={colors.inkMuted} />
        <AppText variant="caption" color="inkMuted" style={styles.flex}>
          {t('kundliForm.privacy')}
        </AppText>
      </View>

      {/* Sheets mount only while open, so each starts from the current value. */}
      {sheet === 'place' && (
        <PlaceSearchModal
          visible
          onClose={() => setSheet(null)}
          onSelect={(p) => {
            setValue('place', p, { shouldValidate: true });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'date' && (
        <DateSheet
          visible
          value={values.birthDate ?? null}
          onClose={() => setSheet(null)}
          onSave={(date) => {
            setValue('birthDate', date, { shouldValidate: true });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'time' && (
        <TimeSheet
          visible
          value={values.birthTime ?? null}
          onClose={() => setSheet(null)}
          onSave={(time) => {
            setValue('birthTime', time, { shouldValidate: true });
            setSheet(null);
          }}
        />
      )}
    </Screen>
  );
}

/** Round initial (or "+") in the header's quick-pick row. */
function QuickAvatar({
  label,
  selected,
  onPress,
  isNew,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  isNew?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.quickItem, pressed && styles.pressed]}
    >
      <View style={[styles.avatar, isNew && styles.avatarNew, selected && styles.avatarSelected]}>
        {isNew ? (
          <Ionicons name="add" size={22} color={colors.gold} />
        ) : (
          <SerifText size={19} color={selected ? 'gold' : 'ivory'}>
            {label.charAt(0).toUpperCase()}
          </SerifText>
        )}
      </View>
      <AppText
        variant="caption"
        weight={selected ? 'bold' : 'regular'}
        color={selected ? 'gold' : isNew ? 'ivory' : 'lavender'}
        numberOfLines={1}
        style={styles.quickLabel}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.75 },
  savedPill: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.55)',
    backgroundColor: 'rgba(214,174,104,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quick: { gap: 8 },
  eyebrow: { letterSpacing: 1 },
  quickRow: { gap: 14, paddingRight: 8 },
  quickItem: { alignItems: 'center', gap: 4, width: 68 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(201,198,227,0.35)',
    backgroundColor: colors.nightRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarNew: {
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
    borderColor: 'rgba(214,174,104,0.7)',
  },
  avatarSelected: {
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: colors.night,
    boxShadow: '0 0 12px rgba(214,174,104,0.35)',
  },
  quickLabel: { maxWidth: 68 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#ECE5D6', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#E8A852' },
  card: {
    gap: 18,
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    boxShadow: '0 10px 30px rgba(16,21,43,0.06)',
  },
  field: { gap: 8 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 54,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  inputError: { borderColor: colors.error },
  input: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: 0 },
  segment: { flexDirection: 'row', gap: 8 },
  genderPill: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  genderSelected: { backgroundColor: colors.night, borderColor: colors.night },
  placeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  placeIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 8, minWidth: 0 },
  unknownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#F6F2E9',
  },
  saveRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 2 },
  privacy: { flexDirection: 'row', gap: 8, paddingHorizontal: 6 },
  footer: { gap: 8 },
  cta: {
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    boxShadow: '0 10px 22px rgba(214,174,104,0.35)',
  },
});
