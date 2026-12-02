import type { ParseKeys, TFunction } from 'i18next';
import type { FieldError } from 'react-hook-form';

/**
 * Form error messages are i18n keys (zod schemas use keys such as 'validation.required'; server errors use
 * 'validation.server'). Translate one for display.
 */
export function fieldError(
  t: TFunction,
  error: Pick<FieldError, 'message'> | undefined,
): string | undefined {
  return error?.message ? t(error.message as ParseKeys) : undefined;
}
