import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { Controller, useForm, type Path } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { TextInputProps } from 'react-native';
import { CheckboxRow } from '@/components/CheckboxRow';
import { FormFooter } from '@/components/FormFooter';
import { applyServerFieldErrors, useFieldError } from '@/components/formErrors';
import { NAVY_HEADER_RADIUS } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { SelectField } from '@/components/SelectField';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import type { AddressRequest } from '@/features/addresses/api';
import { INDIAN_STATES } from '@/features/addresses/indianStates';
import {
  addressFormSchema,
  addressServerFields,
  type AddressFormValues,
} from '@/features/addresses/schema';
import { errorMessage } from '@/lib/errors';

interface AddressFormProps {
  header: ReactNode;
  defaultValues: AddressFormValues;
  submitLabel: string;
  onSubmit: (request: AddressRequest) => Promise<void>;
  extraActions?: ReactNode;
}

type TextKey = 'name' | 'phone' | 'line1' | 'line2' | 'city' | 'pincode' | 'landmark';

export function AddressForm({
  header,
  defaultValues,
  submitLabel,
  onSubmit,
  extraActions,
}: AddressFormProps) {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AddressFormValues, unknown, AddressRequest>({
    resolver: zodResolver(addressFormSchema),
    defaultValues,
  });

  const submit = handleSubmit(async (request) => {
    try {
      await onSubmit(request);
    } catch (error) {
      if (!applyServerFieldErrors(error, setError, addressServerFields)) {
        showToast(errorMessage(error, t), 'error');
      }
    }
  });

  const text = (
    name: TextKey & Path<AddressFormValues>,
    props: TextInputProps & { optional?: boolean; prefix?: string },
  ) => {
    const { optional, ...inputProps } = props;
    return (
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <TextField
            label={t(`address.${name}`)}
            optionalLabel={optional ? t('common.optional') : undefined}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldError(errors[name])}
            {...inputProps}
          />
        )}
      />
    );
  };

  const stateOptions = INDIAN_STATES.map((s) => ({ value: s.code, label: t(`states.${s.code}`) }));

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
      {text('name', { autoCapitalize: 'words', autoComplete: 'name', maxLength: 100 })}
      {text('phone', {
        keyboardType: 'phone-pad',
        autoComplete: 'tel',
        maxLength: 14,
        prefix: t('auth.countryCode'),
      })}
      {text('line1', { autoComplete: 'street-address', maxLength: 200 })}
      {text('line2', { optional: true, maxLength: 200 })}
      {text('city', { autoCapitalize: 'words', maxLength: 100 })}
      <Controller
        control={control}
        name="state"
        render={({ field }) => (
          <SelectField
            label={t('address.state')}
            placeholder={t('address.selectState')}
            options={stateOptions}
            value={field.value ?? undefined}
            onChange={field.onChange}
            error={fieldError(errors.state)}
          />
        )}
      />
      {text('pincode', { keyboardType: 'number-pad', autoComplete: 'postal-code', maxLength: 6 })}
      {text('landmark', { optional: true, maxLength: 200 })}
      {!defaultValues.isDefault && (
        <Controller
          control={control}
          name="isDefault"
          render={({ field }) => (
            <CheckboxRow
              label={t('address.default')}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}
    </Screen>
  );
}
