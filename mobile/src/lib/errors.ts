import type { TFunction } from 'i18next';
import { ApiError, NetworkError, SessionExpiredError } from '@/lib/api';

/** A user-facing, translated message for any error thrown by the API client. */
export function errorMessage(error: unknown, t: TFunction): string {
  if (error instanceof NetworkError) return t('errors.network');
  if (error instanceof SessionExpiredError) return t('errors.sessionExpired');
  if (error instanceof ApiError) {
    if (error.status === 429) return t('errors.rateLimited');
    if (error.status === 404) return t('errors.notFound');
    if (error.code === 'user.blocked') return t('auth.errors.blocked');
    if (error.code === 'birth_profile.duplicate') return t('birthProfile.duplicate');
  }
  return t('errors.generic');
}
