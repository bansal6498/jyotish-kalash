import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/Button';
import { CheckboxRow } from '@/components/CheckboxRow';
import { ChipGroup } from '@/components/ChipGroup';
import { DateField, TimeField } from '@/components/DateTimeFields';
import { FormFooter } from '@/components/FormFooter';
import { useFieldError } from '@/components/formErrors';
import { Header } from '@/components/Header';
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
import { GENDERS } from '@/features/me/api';
import { PlaceField } from '@/features/places/PlaceField';
import { errorMessage } from '@/lib/errors';
import { spacing } from '@/theme';

/** Kundli tab: enter birth details (optionally saving them) or open a saved Kundli. */
export default function KundliFormScreen() {
  const { t } = useTranslation();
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

  const submit = handleSubmit(async (values) => {
    const details = toBirthDetails(values);
    try {
      if (values.save && !atLimit) {
        const saved = await saveProfile.mutateAsync({
          ...details,
          label: t('kundli.savedLabel'),
          isPrimary: (profiles.data?.length ?? 0) === 0,
        });
        router.push({ pathname: '/kundli/[id]', params: { id: saved.id } });
      } else {
        await preview.mutateAsync(details);
        router.push({ pathname: '/kundli/[id]', params: { id: KUNDLI_PREVIEW_ID } });
      }
    } catch (error) {
      showToast(errorMessage(error, t), 'error');
    }
  });

  return (
    <Screen
      edges={['top']}
      header={<Header title={t('kundli.title')} back={false} />}
      footer={
        <FormFooter
          submitLabel={t('kundli.show')}
          onSubmit={() => void submit()}
          submitting={formState.isSubmitting}
        />
      }
    >
      <View style={styles.nameGroup}>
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
        <View style={styles.savedLink}>
          <Button
            title={t('kundli.openSaved')}
            variant="ghost"
            fullWidth={false}
            onPress={() => router.push('/kundli/saved')}
          />
        </View>
      </View>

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
      <Controller
        control={control}
        name="save"
        render={({ field }) => (
          <CheckboxRow
            label={atLimit ? t('kundli.saveLimit', { max: MAX_BIRTH_PROFILES }) : t('kundli.save')}
            value={field.value && !atLimit}
            onChange={field.onChange}
            disabled={atLimit}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  nameGroup: { gap: 0 },
  savedLink: { alignItems: 'flex-end', marginTop: -spacing.xs },
});
