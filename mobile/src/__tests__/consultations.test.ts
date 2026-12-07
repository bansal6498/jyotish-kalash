import { bookingSchema, catalogSchema } from '@/features/consultations/schemas';
import {
  canJoin,
  countdownTo,
  formatRupees,
  istDateKey,
  isLive,
} from '@/features/consultations/format';

const start = '2026-12-07T11:20:00+05:30';
const end = '2026-12-07T11:50:00+05:30';
const joinOpensAt = '2026-12-07T11:05:00+05:30';
const at = (iso: string) => Date.parse(iso);

const confirmed = {
  status: 'confirmed' as const,
  meetLink: 'https://meet.google.com/abc-defg-hij',
  joinOpensAt,
  endAt: end,
};

describe('canJoin', () => {
  it('stays hidden more than 15 minutes before the start', () => {
    expect(canJoin(confirmed, at('2026-12-07T11:04:00+05:30'))).toBe(false);
  });

  it('shows from 15 minutes before the start until the end', () => {
    expect(canJoin(confirmed, at(joinOpensAt))).toBe(true);
    expect(canJoin(confirmed, at('2026-12-07T11:30:00+05:30'))).toBe(true);
    expect(canJoin(confirmed, at(end))).toBe(false);
  });

  it('needs a Meet link and a confirmed booking', () => {
    const now = at('2026-12-07T11:10:00+05:30');
    expect(canJoin({ ...confirmed, meetLink: null }, now)).toBe(false);
    expect(canJoin({ ...confirmed, status: 'cancelled' }, now)).toBe(false);
    expect(canJoin({ ...confirmed, status: 'pendingPayment' }, now)).toBe(false);
  });
});

describe('countdownTo', () => {
  it('splits the time left into days, hours and minutes, rounding up', () => {
    expect(countdownTo(start, at('2026-12-05T09:19:30+05:30'))).toEqual({
      days: 2,
      hours: 2,
      minutes: 1,
    });
  });

  it('is null once the time has passed', () => {
    expect(countdownTo(start, at(start))).toBeNull();
  });
});

describe('isLive', () => {
  it('is true between start and end', () => {
    expect(isLive({ startAt: start, endAt: end }, at('2026-12-07T11:20:00+05:30'))).toBe(true);
    expect(isLive({ startAt: start, endAt: end }, at('2026-12-07T11:19:59+05:30'))).toBe(false);
  });
});

describe('istDateKey', () => {
  it('uses the India date, not UTC', () => {
    // 20:00 UTC on the 6th is 01:30 IST on the 7th.
    expect(istDateKey('2026-12-06T20:00:00Z')).toBe('2026-12-07');
  });
});

describe('formatRupees', () => {
  it('drops paise for whole rupees', () => {
    expect(formatRupees(210000, 'en')).toBe('₹2,100');
  });
});

describe('schemas', () => {
  it('parses the API catalog and booking shapes', () => {
    expect(
      catalogSchema.parse({
        astrologer: {
          id: 'a',
          displayNameEn: 'Pandit',
          displayNameHi: 'पंडित',
          bioEn: null,
          bioHi: null,
          photoUrl: null,
          languages: ['Hindi'],
        },
        types: [
          {
            id: 't',
            nameEn: 'Video consultation',
            nameHi: 'वीडियो परामर्श',
            durationMinutes: 30,
            mode: 'video',
            pricePaise: 210000,
          },
        ],
        rules: {
          minNoticeHours: 2,
          maxDaysAhead: 14,
          holdMinutes: 10,
          cancelBeforeHours: 24,
          rescheduleBeforeHours: 12,
          maxReschedules: 1,
        },
      }).types,
    ).toHaveLength(1);

    const booking = bookingSchema.parse({
      id: 'b',
      bookingNumber: 'C-7K3M9Q',
      type: { id: 't', nameEn: 'Video', nameHi: 'वीडियो', durationMinutes: 30 },
      mode: 'video',
      startAt: start,
      endAt: end,
      pricePaise: 210000,
      status: 'confirmed',
      question: null,
      birthProfile: null,
      astrologerNameEn: 'Pandit',
      astrologerNameHi: 'पंडित',
      meetLink: null,
      joinOpensAt,
      holdExpiresAt: null,
      canCancel: true,
      cancelUntil: '2026-12-06T11:20:00+05:30',
      canReschedule: true,
      rescheduleUntil: '2026-12-06T23:20:00+05:30',
      reschedulesLeft: 1,
      cancelledAt: null,
      cancelReason: null,
      createdAt: '2026-12-05T10:00:00+05:30',
    });
    expect(booking.status).toBe('confirmed');
  });
});
