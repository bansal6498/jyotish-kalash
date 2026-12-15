import type { TFunction } from 'i18next';
import { ApiError, NetworkError, SessionExpiredError } from '@/lib/api';

/** Consultation rule errors with their own message (code after "consultation."). */
const CONSULTATION_ERRORS = [
  'slot_unavailable',
  'closed',
  'not_cancellable',
  'cancel_window_closed',
  'not_reschedulable',
  'reschedule_limit',
  'reschedule_window_closed',
  'same_slot',
] as const;

/** Payment errors with their own message (code after "payment."). */
const PAYMENT_ERRORS = [
  'not_configured',
  'already_paid',
  'in_progress',
  'provider_unavailable',
  'not_payable',
] as const;

/** Shop errors with their own message (code after "shop."). */
const SHOP_ERRORS = [
  'cart_empty',
  'cart_full',
  'insufficient_stock',
  'product_unavailable',
  'quantity_limit',
  'unavailable',
  'not_cancellable',
  'changed',
  'invoice_unavailable',
] as const;

/** A user-facing, translated message for any error thrown by the API client. */
export function errorMessage(error: unknown, t: TFunction): string {
  if (error instanceof NetworkError) return t('errors.network');
  if (error instanceof SessionExpiredError) return t('errors.sessionExpired');
  if (error instanceof ApiError) {
    if (error.status === 429) return t('errors.rateLimited');
    if (error.status === 404) return t('errors.notFound');
    if (error.code === 'user.blocked') return t('auth.errors.blocked');
    if (error.code === 'birth_profile.duplicate') return t('birthProfile.duplicate');
    const consultation = CONSULTATION_ERRORS.find((c) => error.code === `consultation.${c}`);
    if (consultation) return t(`consult.errors.${consultation}`);
    const payment = PAYMENT_ERRORS.find((c) => error.code === `payment.${c}`);
    if (payment) return t(`payments.errors.${payment}`);
    const shop = SHOP_ERRORS.find((c) => error.code === `shop.${c}`);
    if (shop) return t(`shop.errors.${shop}`);
  }
  return t('errors.generic');
}
