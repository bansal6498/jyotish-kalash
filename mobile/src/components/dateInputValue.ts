// Converts between Date and the value of an HTML <input type="date"> ("YYYY-MM-DD") or
// <input type="time"> ("HH:mm"), in local time. Used by the web date/time picker sheet.

const pad = (n: number) => String(n).padStart(2, '0');

export function toInputValue(mode: 'date' | 'time', date: Date): string {
  return mode === 'date'
    ? `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    : `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Applies an input value to `base`, keeping the parts the input does not set (the time for a date,
 * the day for a time), like the native picker. Returns null for an empty or malformed value.
 */
export function fromInputValue(mode: 'date' | 'time', value: string, base: Date): Date | null {
  const result = new Date(base.getTime());
  if (mode === 'date') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return null;
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    result.setFullYear(year, month - 1, day);
    if (result.getMonth() !== month - 1) return null; // e.g. 2023-02-31
    return result;
  }
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  if (hours > 23 || minutes > 59) return null;
  result.setHours(hours, minutes, 0, 0);
  return result;
}

/** Keeps a picked date inside the allowed range, as the native picker does. */
export function clampDate(date: Date, minimum?: Date, maximum?: Date): Date {
  if (minimum && date < minimum) return new Date(minimum.getTime());
  if (maximum && date > maximum) return new Date(maximum.getTime());
  return date;
}
