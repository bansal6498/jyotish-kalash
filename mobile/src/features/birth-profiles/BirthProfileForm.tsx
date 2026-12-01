import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { CheckboxRow } from '@/components/CheckboxRow';
import { ChipGroup } from '@/components/ChipGroup';
import { DateField, TimeField } from '@/components/DateTimeFields';
import { FormFooter } from '@/components/FormFooter';
import { applyServerFieldErrors, useFieldError } from '@/components/formErrors';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import type { BirthProfileRequest } from '@/features/birth-profiles/api';
import {
  birthProfileFormSchema,
  birthProfileServerFields,
  type BirthProfileFormValues,
} from '@/features/birth-profiles/schema';
import { GENDERS } from '@/features/me/api';
import { PlaceField } from '@/features/places/PlaceField';
import { errorMessage } from '@/lib/errors';
import { colors, radius, spacing } from '@/theme';

const LABEL_KEYS = [
  'self',
  'spouse',
  'son',
  'daughter',
  'father',
  'mother',
  'sibling',
  'friend',
] as const;

interface BirthProfileFormProps {
  header: ReactNode;
  defaultValues: BirthProfileFormValues;
  submitLabel: string;
  onSubmit: (request: BirthProfileRequest) => Promise<void>;
  /** Show relationship label and "make primary" (hidden in first-time profile setup). */
  showLabelAndPrimary?: boolean;
  /** Extra section above the birth fields (profile setup adds "About you"). */
  intro?: ReactNode;
  extraActions?: ReactNode;
}

export function BirthProfileForm({
  header,
  defaultValues,
  submitLabel,
  onSubmit,
  showLabelAndPrimary = true,
  intro,
  extraActions,
}: BirthProfileFormProps) {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  const {
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<BirthProfileFormValues, unknown, BirthProfileRequest>({
    resolver: zodResolver(birthProfileFormSchema),
    defaultValues,
  });

  const timeUnknown = useWatch({ control, name: 'timeUnknown' });
  const genderOptions = GENDERS.map((g) => ({ value: g, label: t(`profile.genders.${g}`) }));

  const submit = handleSubmit(async (request) => {
    try {
      await onSubmit(request);
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, birthProfileServerFields)) {
        showToast(errorMessage(error, t), 'error');
      }
    }
  });

  return (
    <Screen
      header={header}
      footer={
        <FormFooter
          submitLabel={submitLabel}
          onSubmit={() => void submit()}
          submitting={isSubmitting}
        >
          {extraActions}
        </FormFooter>
      }
    >
      {intro}

      {showLabelAndPrimary && (
        <Controller
          control={control}
          name="label"
          render={({ field }) => (
            <View style={styles.group}>
              <TextField
                label={t('birthProfile.label')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                maxLength={50}
                error={fieldError(errors.label)}
              />
              <View style={styles.suggestions}>
                {LABEL_KEYS.map((key) => {
                  const text = t(`birthProfile.labels.${key}`);
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      onPress={() => setValue('label', text, { shouldValidate: true })}
                      style={[styles.suggestion, field.value === text && styles.suggestionActive]}
                    >
                      <AppText variant="caption">{text}</AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        />
      )}

      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <TextField
            label={t(showLabelAndPrimary ? 'birthProfile.name' : 'profile.name')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            autoCapitalize="words"
            autoComplete="name"
            maxLength={100}
            error={fieldError(errors.name)}
          />
        )}
      />

      <Controller
        control={control}
        name="gender"
        render={({ field }) => (
          <ChipGroup
            label={t('birthProfile.gender')}
            options={genderOptions}
            value={field.value}
            onChange={field.onChange}
            error={fieldError(errors.gender)}
          />
        )}
      />

      <Controller
        control={control}
        name="birthDate"
        render={({ field }) => (
          <DateField
            label={t('birthProfile.date')}
            value={field.value}
            onChange={field.onChange}
            maximumDate={new Date()}
            error={fieldError(errors.birthDate)}
          />
        )}
      />

      <Controller
        control={control}
        name="birthTime"
        render={({ field }) => (
          <TimeField
            label={t('birthProfile.time')}
            value={timeUnknown ? null : field.value}
            onChange={field.onChange}
            disabled={timeUnknown}
            error={fieldError(errors.birthTime)}
          />
        )}
      />
      <Controller
        control={control}
        name="timeUnknown"
        render={({ field }) => (
          <CheckboxRow
            label={t('birthProfile.timeUnknown')}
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
        render={({ field }) => (
          <PlaceField
            label={t('birthProfile.place')}
            value={field.value}
            onChange={field.onChange}
            error={fieldError(errors.place)}
          />
        )}
      />

      {showLabelAndPrimary && !defaultValues.isPrimary && (
        <Controller
          control={control}
          name="isPrimary"
          render={({ field }) => (
            <CheckboxRow
              label={t('birthProfile.primary')}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  suggestion: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  suggestionActive: { backgroundColor: colors.primarySoft },
});
