import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { CheckboxRow } from '@/components/CheckboxRow';
import { ChipGroup } from '@/components/ChipGroup';
import { FormFooter } from '@/components/FormFooter';
import { applyServerFieldErrors, useFieldError } from '@/components/formErrors';
import { NAVY_HEADER_RADIUS } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import type { BirthProfileRequest } from '@/features/birth-profiles/api';
import {
  BirthDateField,
  BirthPlaceField,
  BirthTimeField,
} from '@/features/birth-profiles/BirthSheetFields';
import {
  birthProfileFormSchema,
  birthProfileServerFields,
  type BirthProfileFormValues,
} from '@/features/birth-profiles/schema';
import { GENDERS } from '@/features/me/api';
import { errorMessage } from '@/lib/errors';

interface BirthProfileFormProps {
  header: ReactNode;
  defaultValues: BirthProfileFormValues;
  submitLabel: string;
  onSubmit: (request: BirthProfileRequest) => Promise<void>;
  extraActions?: ReactNode;
}

export function BirthProfileForm({
  header,
  defaultValues,
  submitLabel,
  onSubmit,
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
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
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
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <TextField
            label={t('birthProfile.name')}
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
          <BirthDateField
            label={t('birthProfile.date')}
            value={field.value}
            onChange={field.onChange}
            error={fieldError(errors.birthDate)}
          />
        )}
      />

      <Controller
        control={control}
        name="birthTime"
        render={({ field }) => (
          <BirthTimeField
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
          <BirthPlaceField
            label={t('birthProfile.place')}
            value={field.value}
            onChange={field.onChange}
            error={fieldError(errors.place)}
          />
        )}
      />

      {!defaultValues.isPrimary && (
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
