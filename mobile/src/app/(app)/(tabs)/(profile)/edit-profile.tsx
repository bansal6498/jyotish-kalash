import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { ChipGroup } from '@/components/ChipGroup';
import { FormFooter } from '@/components/FormFooter';
import { applyServerFieldErrors, useFieldError } from '@/components/formErrors';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { LANGUAGES } from '@/i18n';
import { GENDERS, useMe, useUpdateMe, type Me, type UpdateMeRequest } from '@/features/me/api';
import { errorMessage } from '@/lib/errors';
import { usePreferences } from '@/stores/preferences';

const schema = z.object({
  name: z.string().trim().min(2, 'validation.nameLength').max(100, 'validation.nameLength'),
  email: z
    .string()
    .trim()
    .max(256, 'validation.tooLong')
    .refine((v) => v === '' || z.email().safeParse(v).success, 'validation.email')
    .transform((v) => (v === '' ? null : v)),
  gender: z.enum(GENDERS).nullable(),
  preferredLanguage: z.enum(LANGUAGES),
});
type FormValues = z.input<typeof schema>;

function EditProfileForm({ me }: { me: Me }) {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  const update = useUpdateMe();
  const setLanguage = usePreferences((s) => s.setLanguage);
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues, unknown, UpdateMeRequest>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: me.name ?? '',
      email: me.email ?? '',
      gender: me.gender,
      preferredLanguage: me.preferredLanguage,
    },
  });

  const submit = handleSubmit(async (request) => {
    try {
      await update.mutateAsync(request);
      setLanguage(request.preferredLanguage);
      showToast(t('toast.saved'));
      router.back();
    } catch (error) {
      if (
        !applyServerFieldErrors(error, setError, { name: 'name', email: 'email', gender: 'gender' })
      ) {
        showToast(errorMessage(error, t), 'error');
      }
    }
  });

  return (
    <Screen
      header={<Header title={t('nav.editProfile')} />}
      footer={
        <FormFooter
          submitLabel={t('common.save')}
          onSubmit={() => void submit()}
          submitting={isSubmitting}
        />
      }
    >
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <TextField
            label={t('profile.name')}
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
        name="email"
        render={({ field }) => (
          <TextField
            label={t('profile.email')}
            optionalLabel={t('common.optional')}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            maxLength={256}
            error={fieldError(errors.email)}
          />
        )}
      />
      <Controller
        control={control}
        name="gender"
        render={({ field }) => (
          <ChipGroup
            label={t('profile.gender')}
            options={GENDERS.map((g) => ({ value: g, label: t(`profile.genders.${g}`) }))}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        control={control}
        name="preferredLanguage"
        render={({ field }) => (
          <ChipGroup
            label={t('language.label')}
            options={LANGUAGES.map((l) => ({ value: l, label: t(`language.${l}`) }))}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
    </Screen>
  );
}

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const me = useMe();
  if (me.data) return <EditProfileForm me={me.data} />;
  return (
    <Screen header={<Header title={t('nav.editProfile')} />} scroll={false}>
      {me.isError ? (
        <ErrorState message={errorMessage(me.error, t)} onRetry={() => void me.refetch()} />
      ) : (
        <LoadingState />
      )}
    </Screen>
  );
}
