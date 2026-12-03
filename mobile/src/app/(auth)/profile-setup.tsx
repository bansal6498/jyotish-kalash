import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Header } from '@/components/Header';
import { useLanguage } from '@/components/useLanguage';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { birthProfileKeys, createBirthProfile } from '@/features/birth-profiles/api';
import { BirthProfileForm } from '@/features/birth-profiles/BirthProfileForm';
import { emptyBirthProfileForm } from '@/features/birth-profiles/schema';
import { meKeys, updateMe, useMe } from '@/features/me/api';
import { errorMessage } from '@/lib/errors';
import { useSession } from '@/stores/session';
import { spacing } from '@/theme';

/** After the first login: the user's name + their own (primary) birth profile. */
export default function ProfileSetupScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const me = useMe();
  const queryClient = useQueryClient();
  const signOut = useSession((s) => s.signOut);
  const setProfileComplete = useSession((s) => s.setProfileComplete);

  const header = (
    <Header
      title={t('setup.title')}
      back={false}
      right={
        <Button
          title={t('settings.logout')}
          variant="ghost"
          fullWidth={false}
          onPress={() => void signOut()}
        />
      }
    />
  );

  if (me.isPending) return <LoadingState />;
  if (me.isError) {
    return <ErrorState message={errorMessage(me.error, t)} onRetry={() => void me.refetch()} />;
  }

  return (
    <BirthProfileForm
      header={header}
      showLabelAndPrimary={false}
      submitLabel={t('setup.finish')}
      defaultValues={emptyBirthProfileForm({
        label: t('birthProfile.labels.self'),
        name: me.data.name ?? '',
        gender: me.data.gender,
        isPrimary: true,
      })}
      intro={
        <View style={styles.intro}>
          <AppText color="textMuted">{t('setup.subtitle')}</AppText>
        </View>
      }
      onSubmit={async (request) => {
        // Name and gender go to the account; the same details are the user's own birth profile.
        const updated = await updateMe({
          name: request.name,
          email: me.data.email,
          gender: request.gender,
          preferredLanguage: language,
        });
        if (!updated.profileComplete) {
          await createBirthProfile({ ...request, isPrimary: true });
        }
        queryClient.setQueryData(meKeys.me, { ...updated, profileComplete: true });
        await queryClient.invalidateQueries({ queryKey: birthProfileKeys.all });
        // Switching the guard moves the user to the home screen.
        await setProfileComplete(true);
      }}
    />
  );
}

const styles = StyleSheet.create({
  intro: { gap: spacing.sm },
});
