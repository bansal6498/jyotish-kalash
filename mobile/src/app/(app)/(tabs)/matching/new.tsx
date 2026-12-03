import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { CheckboxRow } from '@/components/CheckboxRow';
import { ChipGroup } from '@/components/ChipGroup';
import { DateField, TimeField } from '@/components/DateTimeFields';
import { FormFooter } from '@/components/FormFooter';
import { useFieldError } from '@/components/formErrors';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { SelectField } from '@/components/SelectField';
import { LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { useCreateMatch } from '@/features/astrology/api';
import {
  defaultMatchForm,
  matchFormSchema,
  profilesFor,
  toParty,
  type MatchFormValues,
} from '@/features/astrology/matchingSchema';
import { useBirthProfiles, type BirthProfile } from '@/features/birth-profiles/api';
import { PlaceField } from '@/features/places/PlaceField';
import { errorMessage } from '@/lib/errors';
import { colors, radius, spacing } from '@/theme';

export default function NewMatchScreen() {
  const { t } = useTranslation();
  const profiles = useBirthProfiles();
  const header = <Header title={t('matching.newMatch')} />;
  if (profiles.data === undefined && !profiles.isError) {
    return (
      <Screen header={header} scroll={false}>
        <LoadingState />
      </Screen>
    );
  }
  return <MatchForm header={header} profiles={profiles.data ?? []} />;
}

function MatchForm({ header, profiles }: { header: ReactNode; profiles: BirthProfile[] }) {
  const { t } = useTranslation();
  const create = useCreateMatch();
  const { control, handleSubmit, formState } = useForm<MatchFormValues>({
    resolver: zodResolver(matchFormSchema),
    defaultValues: defaultMatchForm(profiles),
  });

  const submit = handleSubmit(async (values) => {
    try {
      const report = await create.mutateAsync({
        boy: toParty(values.boy, 'male'),
        girl: toParty(values.girl, 'female'),
      });
      router.replace({ pathname: '/matching/[id]', params: { id: report.id } });
    } catch (error) {
      showToast(errorMessage(error, t), 'error');
    }
  });

  return (
    <Screen
      header={header}
      footer={
        <FormFooter
          submitLabel={formState.isSubmitting ? t('matching.matching') : t('matching.match')}
          onSubmit={() => void submit()}
          submitting={formState.isSubmitting}
        />
      }
    >
      <PartyFields who="boy" control={control} profiles={profiles} />
      <PartyFields who="girl" control={control} profiles={profiles} />
    </Screen>
  );
}

function PartyFields({
  who,
  control,
  profiles,
}: {
  who: 'boy' | 'girl';
  control: Control<MatchFormValues>;
  profiles: BirthProfile[];
}) {
  const { t } = useTranslation();
  const fieldError = useFieldError();
  const saved = profilesFor(who, profiles);
  const mode = useWatch({ control, name: `${who}.mode` });
  const timeUnknown = useWatch({ control, name: `${who}.timeUnknown` });
  const whoLabel = t(`matching.${who}`);

  return (
    <View style={styles.party}>
      <AppText variant="heading" accessibilityRole="header">
        {whoLabel}
      </AppText>

      {saved.length > 0 && (
        <Controller
          control={control}
          name={`${who}.mode`}
          render={({ field }) => (
            <ChipGroup
              label={t('matching.source', { who: whoLabel })}
              options={[
                { value: 'saved', label: t('matching.useSaved') },
                { value: 'new', label: t('matching.enterNew') },
              ]}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}

      {mode === 'saved' ? (
        <Controller
          control={control}
          name={`${who}.profileId`}
          render={({ field, fieldState }) => (
            <SelectField
              label={t('matching.profile')}
              placeholder={t('matching.chooseProfile')}
              options={saved.map((p) => ({ value: p.id, label: `${p.name} · ${p.label}` }))}
              value={field.value ?? undefined}
              onChange={field.onChange}
              error={fieldError(fieldState.error)}
            />
          )}
        />
      ) : (
        <>
          <Controller
            control={control}
            name={`${who}.name`}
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
            name={`${who}.birthDate`}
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
            name={`${who}.birthTime`}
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
            name={`${who}.timeUnknown`}
            render={({ field }) => (
              <CheckboxRow
                label={t('matching.timeUnknown')}
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
          <Controller
            control={control}
            name={`${who}.place`}
            render={({ field, fieldState }) => (
              <PlaceField
                label={t('matching.place')}
                value={field.value}
                onChange={field.onChange}
                error={fieldError(fieldState.error)}
              />
            )}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  party: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
