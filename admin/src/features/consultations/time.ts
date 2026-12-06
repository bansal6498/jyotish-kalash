import { currentLocale } from '@/i18n';

const IST = 'Asia/Kolkata';

/** "10:40" in IST. */
export function formatTimeIst(value: string): string {
  return new Intl.DateTimeFormat(currentLocale(), {
    timeZone: IST,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

/** The IST calendar date (YYYY-MM-DD) of an instant. */
export function istDate(value: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(new Date(value));
}

/** "10:00:00" → "10:00" for <input type="time">. */
export function toTimeInput(value: string): string {
  return value.slice(0, 5);
}

/** "10:00" → "10:00:00" for the API. */
export function fromTimeInput(value: string): string {
  return value.length === 5 ? `${value}:00` : value;
}
