import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { authErrorMessage, logAuthError } from '@/features/auth/authErrors';
import { useOtpFlow } from '@/features/auth/otpFlow';
import { formatIndianMobile } from '@/features/auth/phoneNumber';
import { colors, spacing } from '@/theme';

const CODE_LENGTH = 6;

function useSecondsUntil(timestamp: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((timestamp - now) / 1000));
}

export default function OtpScreen() {
  const { t } = useTranslation();
  const { phone, status, error, resendAvailableAt, sendCode, confirmCode, reset } = useOtpFlow();
  const [code, setCode] = useState('');
  const secondsLeft = useSecondsUntil(resendAvailableAt);

  // Nothing to verify (e.g. app restarted on this screen): back to the phone number.
  useEffect(() => {
    if (!phone) router.replace('/phone');
  }, [phone]);

  const signingIn = status === 'signingIn';

  useEffect(() => {
    if (error) logAuthError('verify code', error);
  }, [error]);

  const verify = (value: string) => {
    if (value.length !== CODE_LENGTH || signingIn) return;
    confirmCode(value).catch(() => setCode(''));
  };

  const resend = async () => {
    if (!phone) return;
    setCode('');
    try {
      await sendCode(phone, true);
      showToast(t('auth.codeResent'), 'info');
    } catch {
      // The error is shown from the store.
    }
  };

  const changeNumber = () => {
    reset();
    router.back();
  };

  return (
    <Screen
      header={<Header title={t('auth.otpTitle')} />}
      footer={
        <>
          <Button
            title={t('auth.verify')}
            onPress={() => verify(code)}
            loading={signingIn}
            disabled={code.length !== CODE_LENGTH}
          />
          <Button
            title={
              secondsLeft > 0 ? t('auth.resendIn', { seconds: secondsLeft }) : t('auth.resend')
            }
            variant="ghost"
            disabled={secondsLeft > 0 || signingIn || status === 'sending'}
            onPress={() => void resend()}
          />
          <Button title={t('auth.changeNumber')} variant="ghost" onPress={changeNumber} />
        </>
      }
    >
      <AppText color="textMuted">
        {t('auth.otpSubtitle', { phone: phone ? formatIndianMobile(phone) : '' })}
      </AppText>
      <TextField
        label={t('auth.otpLabel')}
        value={code}
        onChangeText={(value) => {
          const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH);
          setCode(digits);
          if (digits.length === CODE_LENGTH) verify(digits);
        }}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={CODE_LENGTH}
        autoFocus
        editable={!signingIn}
        style={styles.code}
        error={error ? authErrorMessage(error, t) : undefined}
      />
      {(status === 'waitingForAutoRetrieval' || signingIn) && (
        <View style={styles.status} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.primary} />
          <AppText variant="caption" color="textMuted" style={styles.statusText}>
            {signingIn ? t('auth.signingIn') : t('auth.autoVerifying')}
          </AppText>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { fontSize: 24, letterSpacing: 8 },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  statusText: { flex: 1 },
});
