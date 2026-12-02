import { currentLocale } from '@/i18n';

/** Dates are stored in UTC and shown in IST. */
const IST = 'Asia/Kolkata';

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(currentLocale(), {
    timeZone: IST,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

/** Birth dates are local calendar dates (YYYY-MM-DD): format without any time-zone shift. */
export function formatLocalDate(value: string): string {
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return value;
  return new Intl.DateTimeFormat(currentLocale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

/** +919876543210 → +91 98765 43210 */
export function formatPhone(value: string | null | undefined): string {
  if (!value) return '—';
  const match = /^\+91(\d{5})(\d{5})$/.exec(value);
  return match ? `+91 ${match[1] ?? ''} ${match[2] ?? ''}` : value;
}
