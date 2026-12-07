import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { useIsOnline } from '@/components/useIsOnline';
import { useLanguage } from '@/components/useLanguage';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { authErrorMessage, logAuthError } from '@/features/auth/authErrors';
import { useOtpFlow } from '@/features/auth/otpFlow';
import { normaliseIndianMobile } from '@/features/auth/phoneNumber';
import { usePreferences } from '@/stores/preferences';
import { colors, spacing, touchTarget } from '@/theme';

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
    <AuthScreen
      title={t('auth.phoneTitle')}
      subtitle={t('auth.phoneSubtitle')}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('language.label')}
          onPress={() => setLanguage(otherLanguage)}
          hitSlop={4}
          style={({ pressed }) => [styles.languageChip, pressed && styles.dim]}
        >
          <Ionicons name="language-outline" size={16} color={colors.gold} />
          <AppText variant="caption" weight="bold" color="ivory">
            {t(`language.${otherLanguage}`)}
          </AppText>
        </Pressable>
      }
      footer={
        <Pressable
          accessibilityRole="button"
          disabled={sending}
          onPress={() => setGuest(true)}
          hitSlop={6}
          style={({ pressed }) => [styles.link, (pressed || sending) && styles.dim]}
        >
          <AppText variant="label" weight="bold" color="goldDeep">
            {`${t('auth.skip')} →`}
          </AppText>
        </Pressable>
      }
    >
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
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        error={error ?? (online ? undefined : t('auth.errors.network'))}
      />
      <Button
        title={t('auth.sendCode')}
        variant="gold"
        onPress={() => void submit()}
        loading={sending}
        disabled={!online}
      />
      <View style={styles.privacy}>
        <Ionicons name="shield-checkmark-outline" size={15} color={colors.goldDeep} />
        <AppText variant="caption" color="inkMuted" style={styles.flex}>
          {t('auth.privacyNote')}
        </AppText>
      </View>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dim: { opacity: 0.6 },
  languageChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.45)',
    backgroundColor: 'rgba(214,174,104,0.14)',
  },
  privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  link: { minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: spacing.lg },
});
