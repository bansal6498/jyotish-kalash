import { useTranslation } from 'react-i18next';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import type en from '@/i18n/locales/en.json';
import { ApiError } from '@/lib/api';

/** Zod messages are i18n keys from the `validation` section, translated when shown. */
export type ValidationMessage = `validation.${keyof (typeof en)['validation']}`;

export function useFieldError() {
  const { t } = useTranslation();
  return (error: { message?: string | undefined } | undefined): string | undefined =>
    error?.message ? t(error.message as ValidationMessage) : undefined;
}

/**
 * Marks fields the API rejected (400 `errors: { field: [...] }`). Server messages are English
 * only, so the field shows a generic translated message. Returns true if any field matched.
 */
export function applyServerFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fieldMap: Record<string, Path<T>>,
): boolean {
  if (!(error instanceof ApiError) || error.status !== 400) return false;
  let matched = false;
  for (const field of Object.keys(error.fieldErrors)) {
    const target = fieldMap[field];
    if (target) {
      setError(target, {
        type: 'server',
        message: 'validation.server' satisfies ValidationMessage,
      });
      matched = true;
    }
  }
  return matched;
}
