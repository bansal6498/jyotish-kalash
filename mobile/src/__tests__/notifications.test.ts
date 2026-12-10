import {
  notificationPageSchema,
  notificationSettingsSchema,
  notificationText,
  type AppNotification,
} from '@/features/notifications/schemas';
import { notificationTarget } from '@/features/notifications/targets';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('notificationTarget', () => {
  it('opens a booking, a payment and the inbox', () => {
    expect(notificationTarget(`/consultations/${ID}`)).toEqual({
      pathname: '/consult/[id]',
      params: { id: ID },
    });
    expect(notificationTarget(`/payments/${ID}`)).toEqual({
      pathname: '/payments/[id]',
      params: { id: ID },
    });
    expect(notificationTarget('/notifications')).toBe('/notifications');
  });

  it('ignores anything it does not know', () => {
    expect(notificationTarget(null)).toBeNull();
    expect(notificationTarget('')).toBeNull();
    expect(notificationTarget('/settings')).toBeNull();
    expect(notificationTarget('/consultations/not-an-id')).toBeNull();
    expect(notificationTarget(`/consultations/${ID}/extra`)).toBeNull();
    expect(notificationTarget(`jyotishkalash://consultations/${ID}`)).toBeNull();
    expect(notificationTarget(`https://evil.example/consultations/${ID}`)).toBeNull();
  });
});

describe('notification schemas', () => {
  const entry = {
    id: ID,
    type: 'bookingConfirmed',
    category: 'consultation',
    titleEn: 'Booking confirmed',
    titleHi: 'बुकिंग पक्की',
    bodyEn: 'Your session is booked.',
    bodyHi: 'आपका सत्र बुक हो गया।',
    path: `/consultations/${ID}`,
    sentAt: '2026-12-10T10:00:00+05:30',
    readAt: null,
  };

  it('reads an inbox page', () => {
    const page = notificationPageSchema.parse({
      items: [entry],
      page: 1,
      pageSize: 50,
      totalCount: 1,
    });
    expect(page.items[0]?.readAt).toBeNull();
  });

  it('picks the text in the app language', () => {
    const n: AppNotification = notificationPageSchema.parse({
      items: [entry],
      page: 1,
      pageSize: 50,
      totalCount: 1,
    }).items[0]!;
    expect(notificationText(n, 'hi').title).toBe('बुकिंग पक्की');
    expect(notificationText(n, 'en').body).toBe('Your session is booked.');
  });

  it('knows the four toggles', () => {
    expect(
      notificationSettingsSchema.parse({
        consultation: true,
        payment: true,
        updates: true,
        marketing: false,
      }).marketing,
    ).toBe(false);
    expect(() => notificationSettingsSchema.parse({ consultation: true })).toThrow();
  });
});
