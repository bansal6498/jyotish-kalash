import type { TFunction } from 'i18next';
import { ApiError, NetworkError } from '@/lib/api';
import { firebaseErrorCode, PhoneAuthUnavailableError } from '@/features/auth/phoneAuth';

/**
 * Development only: logs the error code (never the phone number or tokens) so Metro shows why
 * login failed. Codes are listed at https://firebase.google.com/docs/reference/js/auth#autherrorcodes
 */
export function logAuthError(step: string, error: unknown): void {
  if (!__DEV__) return;
  const code =
    error instanceof ApiError
      ? `api ${String(error.status)} ${error.code ?? ''}`
      : firebaseErrorCode(error);
  const message = error instanceof Error ? error.message : String(error);
  console.warn(`[auth] ${step} failed: ${code ?? 'unknown'} — ${message}`);
}

/** Translated message for errors from Firebase phone auth or POST /auth/firebase. */
export function authErrorMessage(error: unknown, t: TFunction): string {
  if (error instanceof PhoneAuthUnavailableError) return t('auth.errors.notAvailable');
  if (error instanceof NetworkError) return t('auth.errors.network');
  if (error instanceof ApiError) {
    if (error.status === 429) return t('errors.rateLimited');
    if (error.code === 'user.blocked') return t('auth.errors.blocked');
    return t('auth.errors.generic');
  }
  switch (firebaseErrorCode(error)) {
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return t('auth.errors.invalidPhone');
    case 'auth/invalid-verification-code':
    case 'auth/missing-verification-code':
      return t('auth.errors.invalidCode');
    case 'auth/code-expired':
    case 'auth/session-expired':
    case 'auth/invalid-verification-id':
      return t('auth.errors.codeExpired');
    case 'auth/too-many-requests':
      return t('auth.errors.tooManyRequests');
    case 'auth/quota-exceeded':
      return t('auth.errors.quotaExceeded');
    case 'auth/network-request-failed':
      return t('auth.errors.network');
    default:
      return t('auth.errors.generic');
  }
}
