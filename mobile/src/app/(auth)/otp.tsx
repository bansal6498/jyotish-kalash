import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { NavyIconButton } from '@/components/NavyHeader';
import { TextField } from '@/components/TextField';
import { showToast } from '@/components/Toast';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { authErrorMessage, logAuthError } from '@/features/auth/authErrors';
import { useOtpFlow } from '@/features/auth/otpFlow';
import { formatIndianMobile } from '@/features/auth/phoneNumber';
import { colors, spacing, touchTarget } from '@/theme';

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

  const canResend = secondsLeft === 0 && !signingIn && status !== 'sending';

  return (
    <AuthScreen
      emblemSize={76}
      showName={false}
      left={<NavyIconButton icon="arrow-back" label={t('common.back')} onPress={changeNumber} />}
      title={t('auth.otpTitle')}
      subtitle={
        <AppText color="inkMuted">
          {t('auth.otpSubtitle', { phone: phone ? formatIndianMobile(phone) : '' })}
        </AppText>
      }
      footer={
        <Pressable
          accessibilityRole="button"
          onPress={changeNumber}
          hitSlop={6}
          style={({ pressed }) => [styles.link, pressed && styles.dim]}
        >
          <AppText variant="label" weight="bold" color="goldDeep">
            {t('auth.changeNumber')}
          </AppText>
        </Pressable>
      }
    >
      <TextField
        label={t('auth.otpLabel')}
        value={code}
        onChangeText={(value) => {
          const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH);
          setCode(digits);
          if (digits.length === CODE_LENGTH) verify(digits);
        }}
        placeholder={'•'.repeat(CODE_LENGTH)}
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
          <ActivityIndicator color={colors.goldDeep} />
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {signingIn ? t('auth.signingIn') : t('auth.autoVerifying')}
          </AppText>
        </View>
      )}
      <Button
        title={t('auth.verify')}
        variant="gold"
        onPress={() => verify(code)}
        loading={signingIn}
        disabled={code.length !== CODE_LENGTH}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canResend }}
        disabled={!canResend}
        onPress={() => void resend()}
        hitSlop={6}
        style={({ pressed }) => [styles.resend, pressed && styles.dim]}
      >
        <Ionicons
          name="refresh"
          size={15}
          color={canResend ? colors.goldDeep : colors.inkMuted}
        />
        <AppText
          variant="caption"
          weight={canResend ? 'bold' : 'regular'}
          color={canResend ? 'goldDeep' : 'inkMuted'}
        >
          {secondsLeft > 0 ? t('auth.resendIn', { seconds: secondsLeft }) : t('auth.resend')}
        </AppText>
      </Pressable>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dim: { opacity: 0.6 },
  code: { fontSize: 24, letterSpacing: 10, textAlign: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  resend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    marginTop: -spacing.sm,
  },
  link: { minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: spacing.lg },
});
