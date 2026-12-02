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

/** Today's calendar date in IST, as YYYY-MM-DD. */
export function todayIst(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(new Date());
}

/** Adds days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const [y = 1970, m = 1, d = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** A YYYY-MM-DD date with its weekday, e.g. "Wed, 2 Dec 2026". */
export function formatLocalDateLong(value: string): string {
  const [y = 1970, m = 1, d = 1] = value.split('-').map(Number);
  return new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** A value for <input type="datetime-local"> read as IST → ISO with +05:30 offset. */
export function istLocalToIso(value: string): string {
  return `${value.length === 16 ? `${value}:00` : value}+05:30`;
}

/** The IST calendar date of an instant. */
export function formatDate(value: string): string {
  return new Intl.DateTimeFormat(currentLocale(), { timeZone: IST, dateStyle: 'medium' }).format(
    new Date(value),
  );
}
