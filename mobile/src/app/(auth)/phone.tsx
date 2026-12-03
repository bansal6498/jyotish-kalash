import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useIsOnline } from '@/components/useIsOnline';
import { useLanguage } from '@/components/useLanguage';
import { authErrorMessage, logAuthError } from '@/features/auth/authErrors';
import { useOtpFlow } from '@/features/auth/otpFlow';
import { normaliseIndianMobile } from '@/features/auth/phoneNumber';
import { usePreferences } from '@/stores/preferences';
import { colors, radius, spacing, touchTarget } from '@/theme';

export default function PhoneScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const setLanguage = usePreferences((s) => s.setLanguage);
  const setGuest = usePreferences((s) => s.setGuest);
  const sendCode = useOtpFlow((s) => s.sendCode);
  const sending = useOtpFlow((s) => s.status === 'sending');
  const online = useIsOnline();
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string>();

  const submit = async () => {
    const phone = normaliseIndianMobile(digits);
    if (!phone) {
      setError(t('auth.errors.invalidPhone'));
      return;
    }
    setError(undefined);
    try {
      await sendCode(phone);
      router.push('/otp');
    } catch (e) {
      logAuthError('send code', e);
      setError(authErrorMessage(e, t));
    }
  };

  const otherLanguage = language === 'en' ? 'hi' : 'en';

  return (
    <Screen
      footer={
        <>
          <Button
            title={t('auth.sendCode')}
            onPress={() => void submit()}
            loading={sending}
            disabled={!online}
          />
          <Button
            title={t('auth.skip')}
            variant="ghost"
            disabled={sending}
            onPress={() => setGuest(true)}
          />
        </>
      }
    >
      <View style={styles.topRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('language.label')}
          onPress={() => setLanguage(otherLanguage)}
          style={styles.languageChip}
        >
          <AppText variant="label" color="primary">
            {t(`language.${otherLanguage}`)}
          </AppText>
        </Pressable>
      </View>
      <BrandLogo height={112} style={styles.logo} />
      <AppText variant="title">{t('auth.phoneTitle')}</AppText>
      <AppText color="textMuted">{t('auth.phoneSubtitle')}</AppText>
      <TextField
        label={t('auth.phoneLabel')}
        prefix={t('auth.countryCode')}
        value={digits}
        onChangeText={(value) => setDigits(value.replace(/\D/g, '').slice(0, 10))}
        placeholder={t('auth.phonePlaceholder')}
        keyboardType="number-pad"
        autoComplete="tel-national"
        textContentType="telephoneNumber"
        maxLength={10}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        error={error ?? (online ? undefined : t('auth.errors.network'))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  logo: { alignSelf: 'center' },
  languageChip: {
    minHeight: touchTarget - 8,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primary,
  },
});
