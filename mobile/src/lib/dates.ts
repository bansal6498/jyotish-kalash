// Birth dates/times are local wall-clock values of the birth place (no time zone math here).
const pad = (n: number) => String(n).padStart(2, '0');

/** Date picker value (device-local) → "YYYY-MM-DD" */
export function toIsoDate(date: Date): string {
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Time picker value (device-local) → "HH:mm:00" */
export function toIsoTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
}

/** "YYYY-MM-DD" → Date at local midnight (for the picker). */
export function fromIsoDate(value: string): Date {
  const [y = 1990, m = 1, d = 1] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "HH:mm[:ss]" → a Date with that local time (for the picker). */
export function fromIsoTime(value: string): Date {
  const [h = 12, min = 0] = value.split(':').map(Number);
  return new Date(2000, 0, 1, h, min);
}

const locale = (language: string) => (language === 'hi' ? 'hi-IN' : 'en-IN');

export function formatDisplayDate(value: string, language: string): string {
  return fromIsoDate(value).toLocaleDateString(locale(language), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatDisplayTime(value: string, language: string): string {
  return fromIsoTime(value).toLocaleTimeString(locale(language), {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

/** True if "YYYY-MM-DD" is after today (device date). */
export function isFutureDate(value: string, today = new Date()): boolean {
  return value > toIsoDate(today);
}
