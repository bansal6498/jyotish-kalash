import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { PhotoPicker } from '@/features/me/PhotoPicker';
import { ChipGroup } from '@/components/ChipGroup';
import { FormFooter } from '@/components/FormFooter';
import { applyServerFieldErrors, useFieldError } from '@/components/formErrors';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { GENDERS, useMe, useUpdateMe, type Me, type UpdateMeRequest } from '@/features/me/api';
import { errorMessage } from '@/lib/errors';

const schema = z.object({
  name: z.string().trim().min(2, 'validation.nameLength').max(100, 'validation.nameLength'),
  email: z
    .string()
    .trim()
    .max(256, 'validation.tooLong')
    .refine((v) => v === '' || z.email().safeParse(v).success, 'validation.email')
    .transform((v) => (v === '' ? null : v)),
  gender: z.enum(GENDERS).nullable(),
});
type FormValues = z.input<typeof schema>;

function EditProfileForm({ me }: { me: Me }) {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  const update = useUpdateMe();
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues, unknown, Omit<UpdateMeRequest, 'preferredLanguage'>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: me.name ?? '',
      email: me.email ?? '',
      gender: me.gender,
    },
  });

  const submit = handleSubmit(async (request) => {
    try {
      // Language is changed on its own screen; keep whatever the account has.
      await update.mutateAsync({ ...request, preferredLanguage: me.preferredLanguage });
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
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      header={<NavyHeader title={t('nav.editProfile')} />}
      footer={
        <FormFooter
          submitLabel={t('common.save')}
          onSubmit={() => void submit()}
          submitting={isSubmitting}
        />
      }
    >
      <PhotoPicker photoUrl={me.photoUrl} name={me.name} />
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
    </Screen>
  );
}

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const me = useMe();
  if (me.data) return <EditProfileForm me={me.data} />;
  return (
    <Screen
      edges={[]}
      headerOverlap={NAVY_HEADER_RADIUS}
      header={<NavyHeader title={t('nav.editProfile')} />}
      scroll={false}
    >
      {me.isError ? (
        <ErrorState message={errorMessage(me.error, t)} onRetry={() => void me.refetch()} />
      ) : (
        <LoadingState />
      )}
    </Screen>
  );
}
