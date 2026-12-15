import type { TFunction } from 'i18next';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError, NetworkError } from '@/lib/api';

// API problem codes with their own message (API titles are English-only, so they are not shown directly).
const KNOWN_CODES = {
  'auth.invalid_credentials': 'errors.invalidCredentials',
  'auth.account_locked': 'errors.accountLocked',
  'auth.admin_inactive': 'errors.adminInactive',
  'admin.email_taken': 'errors.emailTaken',
  'admin.cannot_deactivate_self': 'errors.cannotDeactivateSelf',
  'upload.too_large': 'errors.uploadTooLarge',
  'request.too_large': 'errors.uploadTooLarge',
  'upload.unsupported_type': 'errors.uploadType',
  'upload.invalid_image': 'errors.uploadInvalid',
  'storage.not_configured': 'errors.storageNotConfigured',
  'astrology.unavailable': 'errors.astrologyUnavailable',
  'horoscope.incomplete': 'errors.horoscopeIncomplete',
  'horoscope.nothing_to_copy': 'errors.nothingToCopy',
  'horoscope.published_text_required': 'errors.publishedTextRequired',
  'horoscope.published': 'errors.horoscopePublished',
  'horoscope.changed': 'errors.horoscopeChanged',
  'horoscope.template_text': 'errors.horoscopeTemplateText',
  'horoscope.generator_unavailable': 'errors.generatorUnavailable',
  'consultation.closed': 'errors.bookingClosed',
  'consultation.not_cancellable': 'errors.bookingNotCancellable',
  'consultation.not_confirmed': 'errors.bookingNotConfirmed',
  'consultation.not_started': 'errors.bookingNotStarted',
  'payment.not_refundable': 'errors.paymentNotRefundable',
  'payment.nothing_to_refund': 'errors.paymentNothingToRefund',
  'payment.refund_too_large': 'errors.paymentRefundTooLarge',
  'payment.busy': 'errors.paymentBusy',
  'payment.refund_failed': 'errors.paymentRefundFailed',
  'shop.slug_taken': 'errors.shopSlugTaken',
  'shop.sku_taken': 'errors.shopSkuTaken',
  'shop.category_unknown': 'errors.shopCategoryUnknown',
  'shop.stock_negative': 'errors.shopStockNegative',
  'shop.changed': 'errors.shopChanged',
  'shop.invalid_status_change': 'errors.shopInvalidStatus',
  'shop.not_cancellable': 'errors.shopNotCancellable',
  'shop.reorder_mismatch': 'errors.shopReorder',
  validation_failed: 'errors.validation',
} as const;

function isKnownCode(code: string): code is keyof typeof KNOWN_CODES {
  return code in KNOWN_CODES;
}

/** A translated, user-facing message for any error thrown by the API client. */
export function errorMessage(t: TFunction, error: unknown): string {
  if (error instanceof NetworkError) return t('errors.network');
  if (error instanceof ApiError) {
    if (error.code && isKnownCode(error.code)) return t(KNOWN_CODES[error.code]);
    if (error.status === 403) return t('errors.forbidden');
    if (error.status === 404) return t('errors.notFound');
    if (error.status === 429) return t('errors.tooManyRequests');
  }
  return t('errors.generic');
}

/**
 * Puts server-side validation errors (400 problem details keyed by camelCase field) on the matching form fields.
 * Returns true when at least one field was marked.
 */
export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): boolean {
  if (!(error instanceof ApiError)) return false;
  let applied = false;
  for (const field of fields) {
    if (error.fieldErrors[field]?.length) {
      setError(field, { type: 'server', message: 'validation.server' });
      applied = true;
    }
  }
  return applied;
}
