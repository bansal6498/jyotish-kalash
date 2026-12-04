import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { CheckboxRow } from '@/components/CheckboxRow';
import { ChipGroup } from '@/components/ChipGroup';
import { DateField, TimeField } from '@/components/DateTimeFields';
import { FormFooter } from '@/components/FormFooter';
import { useFieldError } from '@/components/formErrors';
import { NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { KUNDLI_PREVIEW_ID, useKundliPreview } from '@/features/astrology/api';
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
} from '@/features/birth-profiles/api';
import { findSameBirth } from '@/features/birth-profiles/sameBirth';
import { GENDERS } from '@/features/me/api';
import { PlaceField } from '@/features/places/PlaceField';
import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useSignedIn } from '@/stores/session';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

/** Kundli tab: enter birth details (optionally saving them) or open a saved Kundli. Guests can't save. */
export default function KundliFormScreen() {
  const { t } = useTranslation();
  const signedIn = useSignedIn();
  const fieldError = useFieldError();
  const profiles = useBirthProfiles();
  const saveProfile = useSaveBirthProfile(undefined);
  const preview = useKundliPreview();
  const { control, handleSubmit, setValue, formState } = useForm<KundliFormValues>({
    resolver: zodResolver(kundliFormSchema),
    defaultValues: emptyKundliForm,
  });
  const timeUnknown = useWatch({ control, name: 'timeUnknown' });
  const atLimit = (profiles.data?.length ?? 0) >= MAX_BIRTH_PROFILES;

  const openKundli = (id: string) => router.push({ pathname: '/kundli/[id]', params: { id } });

  const submit = handleSubmit(async (values) => {
    const details = toBirthDetails(values);
    try {
      // One saved Kundli per person: if these details are already saved (in any language), open it.
      const existing = findSameBirth(profiles.data ?? [], details);
      if (existing) {
        showToast(t('kundli.alreadySaved', { name: existing.name }));
        openKundli(existing.id);
      } else if (signedIn && values.save && !atLimit) {
        const saved = await saveProfile.mutateAsync({
          ...details,
          isPrimary: (profiles.data?.length ?? 0) === 0,
        });
        openKundli(saved.id);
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

  return (
    <Screen
      edges={[]}
      header={
        <NavyHeader
          title={t('kundli.title')}
          subtitle={t('kundli.subtitle')}
          back={false}
          right={
            signedIn ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/kundli/saved')}
                hitSlop={6}
                style={({ pressed }) => [styles.savedPill, pressed && styles.pressed]}
              >
                <Ionicons name="albums-outline" size={15} color={colors.gold} />
                <AppText variant="caption" weight="bold" color="gold">
                  {t('kundli.savedShort')}
                </AppText>
              </Pressable>
            ) : undefined
          }
        />
      }
      footer={
        <FormFooter
          submitLabel={t('kundli.show')}
          onSubmit={() => void submit()}
          submitting={formState.isSubmitting}
        />
      }
    >
      <View style={styles.card}>
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <TextField
              label={t('matching.name')}
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              autoCapitalize="words"
              maxLength={100}
              error={fieldError(fieldState.error)}
            />
          )}
        />
        <Controller
          control={control}
          name="gender"
          render={({ field }) => (
            <ChipGroup
              label={t('birthProfile.gender')}
              options={GENDERS.map((g) => ({ value: g, label: t(`profile.genders.${g}`) }))}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        <Controller
          control={control}
          name="birthDate"
          render={({ field, fieldState }) => (
            <DateField
              label={t('matching.date')}
              value={field.value}
              onChange={field.onChange}
              maximumDate={new Date()}
              error={fieldError(fieldState.error)}
            />
          )}
        />
        <Controller
          control={control}
          name="birthTime"
          render={({ field, fieldState }) => (
            <TimeField
              label={t('matching.time')}
              value={timeUnknown ? null : field.value}
              onChange={field.onChange}
              disabled={timeUnknown}
              error={fieldError(fieldState.error)}
            />
          )}
        />
        <Controller
          control={control}
          name="timeUnknown"
          render={({ field }) => (
            <CheckboxRow
              label={t('matching.timeUnknown')}
              value={field.value}
              onChange={(value) => {
                field.onChange(value);
                if (value) setValue('birthTime', null, { shouldValidate: true });
              }}
            />
          )}
        />
        <Controller
          control={control}
          name="place"
          render={({ field, fieldState }) => (
            <PlaceField
              label={t('matching.place')}
              value={field.value}
              onChange={field.onChange}
              error={fieldError(fieldState.error)}
            />
          )}
        />
        {signedIn ? (
          <Controller
            control={control}
            name="save"
            render={({ field }) => (
              <CheckboxRow
                label={
                  atLimit ? t('kundli.saveLimit', { max: MAX_BIRTH_PROFILES }) : t('kundli.save')
                }
                value={field.value && !atLimit}
                onChange={field.onChange}
                disabled={atLimit}
              />
            )}
          />
        ) : (
          <AppText variant="caption" color="textMuted">
            {t('guest.kundliNotSaved')}
          </AppText>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 16,
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    boxShadow: '0 10px 30px rgba(16,21,43,0.06)',
  },
  savedPill: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.55)',
    backgroundColor: 'rgba(214,174,104,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pressed: { opacity: 0.75 },
});
