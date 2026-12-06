import type { Booking } from '@/features/consultations/api';

// Consultations run on India time. IST has no daylight saving, so a fixed +05:30 shift is exact
// and does not depend on the device's time zone or on Intl time-zone support.
const IST_OFFSET_MS = 330 * 60_000;

const locale = (language: string) => (language === 'hi' ? 'hi-IN' : 'en-IN');

/** A Date whose UTC fields read as the IST wall clock of `iso`. */
function istShifted(iso: string): Date {
  return new Date(Date.parse(iso) + IST_OFFSET_MS);
}

/** "YYYY-MM-DD" of the IST day an instant falls on. */
export function istDateKey(iso: string): string {
  return istShifted(iso).toISOString().slice(0, 10);
}

/** "10:40 am" in IST. */
export function formatSlotTime(iso: string, language: string): string {
  return istShifted(iso).toLocaleTimeString(locale(language), {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  });
}

/** "Mon, 7 Dec" for an IST "YYYY-MM-DD" day. */
export function formatDayShort(dateKey: string, language: string): string {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString(locale(language), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** "Monday, 7 December 2026" for an instant, in IST. */
export function formatLongDate(iso: string, language: string): string {
  return istShifted(iso).toLocaleDateString(locale(language), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "7 Dec, 10:40 am" for an instant, in IST. */
export function formatDateTime(iso: string, language: string): string {
  const day = istShifted(iso).toLocaleDateString(locale(language), {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  return `${day}, ${formatSlotTime(iso, language)}`;
}

/** "₹2,100" (no paise when whole). */
export function formatRupees(paise: number, language: string): string {
  const rupees = paise / 100;
  return rupees.toLocaleString(locale(language), {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export interface Countdown {
  days: number;
  hours: number;
  minutes: number;
}

/** Time left until `iso`, rounded up to the minute; null once it has passed. */
export function countdownTo(iso: string, now: number): Countdown | null {
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return null;
  const totalMinutes = Math.ceil(ms / 60_000);
  return {
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
  };
}

/** Whether the session is under way (started, not yet ended). */
export function isLive(booking: Pick<Booking, 'startAt' | 'endAt'>, now: number): boolean {
  return Date.parse(booking.startAt) <= now && now < Date.parse(booking.endAt);
}

/**
 * The join button shows for a confirmed booking once the astrologer has added the Meet link and
 * the session starts within 15 minutes (the API's `joinOpensAt`), until it ends.
 */
export function canJoin(
  booking: Pick<Booking, 'status' | 'meetLink' | 'joinOpensAt' | 'endAt'>,
  now: number,
): boolean {
  return (
    booking.status === 'confirmed' &&
    booking.meetLink !== null &&
    Date.parse(booking.joinOpensAt) <= now &&
    now < Date.parse(booking.endAt)
  );
}
