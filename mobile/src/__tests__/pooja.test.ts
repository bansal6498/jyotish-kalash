import { notificationTarget } from '@/features/notifications/targets';
import {
  advanceAmount,
  cancellationFee,
  certificateFileName,
  poojaBookingPageSchema,
  poojaBookingSchema,
  poojaSchema,
} from '@/features/pooja/schemas';

const ID = '0193c8a4-1111-7000-8000-000000000001';

const participant = {
  name: 'Rahul Sharma',
  dateOfBirth: '1990-04-12',
  birthTime: '06:45',
  birthPlace: 'Kanpur',
  fatherName: 'Suresh Sharma',
  grandfatherName: 'Ramesh Sharma',
  gotra: 'Bharadwaj',
};

describe('pooja response shapes', () => {
  it('parses a pooja with its places', () => {
    const pooja = poojaSchema.parse({
      id: ID,
      nameEn: 'Rudrabhishek',
      nameHi: 'रुद्राभिषेक',
      descriptionEn: null,
      descriptionHi: null,
      benefitsEn: null,
      benefitsHi: null,
      imageUrl: null,
      durationEn: 'About 2 hours',
      durationHi: 'लगभग 2 घंटे',
      places: [
        { id: ID, nameEn: 'Kashi Vishwanath', nameHi: 'काशी विश्वनाथ', pricePaise: 510000 },
        { id: ID, nameEn: 'Mahakaleshwar', nameHi: 'महाकालेश्वर', pricePaise: 710000 },
      ],
      advanceEnabled: false,
      advancePercent: 50,
      cancellationFeePercent: 20,
      maxParticipants: 5,
      minDaysAhead: 2,
    });
    expect(pooja.places.map((p) => p.pricePaise)).toEqual([510000, 710000]);
  });

  it('parses a booking and a page of bookings', () => {
    const booking = {
      id: ID,
      bookingNumber: 'P-7K3M9Q',
      status: 'scheduled',
      poojaId: ID,
      placeId: ID,
      poojaNameEn: 'Rudrabhishek',
      poojaNameHi: 'रुद्राभिषेक',
      placeNameEn: 'Kashi Vishwanath',
      placeNameHi: 'काशी विश्वनाथ',
      imageUrl: null,
      participants: [participant],
      sankalpText: 'Good health',
      preferredDate: '2026-12-20',
      poojaDate: '2026-12-21',
      muhuratText: '6:15–7:30 am',
      pricePaise: 510000,
      payAdvance: true,
      advancePaise: 204000,
      paidPaise: 204000,
      balancePaise: 306000,
      nextPaymentPaise: 306000,
      canPay: true,
      canCancel: true,
      cancellationFeePercent: 20,
      cancellationFeePaise: 40800,
      cancelReason: null,
      certificateAvailable: false,
      canRebook: true,
      expiresAt: null,
      payments: [
        {
          paymentId: ID,
          amountPaise: 204000,
          refundedPaise: 0,
          status: 'captured',
          invoiceNumber: null,
          paidAt: '2026-12-15T05:00:00+00:00',
        },
      ],
      createdAt: '2026-12-15T04:58:00+00:00',
      completedAt: null,
    };
    expect(poojaBookingSchema.parse(booking).balancePaise).toBe(306000);
    expect(() => poojaBookingSchema.parse({ ...booking, status: 'lost' })).toThrow();

    const page = poojaBookingPageSchema.parse({
      items: [
        {
          id: ID,
          bookingNumber: 'P-7K3M9Q',
          status: 'advancePaid',
          poojaNameEn: 'Rudrabhishek',
          poojaNameHi: 'रुद्राभिषेक',
          placeNameEn: 'Kashi Vishwanath',
          placeNameHi: 'काशी विश्वनाथ',
          imageUrl: null,
          poojaDate: null,
          pricePaise: 510000,
          balancePaise: 306000,
          createdAt: '2026-12-15T04:58:00+00:00',
        },
      ],
      page: 1,
      pageSize: 50,
      totalCount: 1,
    });
    expect(page.items).toHaveLength(1);
  });
});

describe('pooja money (same rules as the API)', () => {
  it('rounds the advance up to whole rupees and keeps it below the price', () => {
    expect(advanceAmount(510000, 40)).toBe(204000);
    expect(advanceAmount(210050, 50)).toBe(105100); // ₹1,050.25 → ₹1,051
    expect(advanceAmount(10000, 90)).toBe(9000);
    expect(advanceAmount(150, 90)).toBe(149); // never the full price
    expect(advanceAmount(0, 50)).toBe(0);
  });

  it('keeps the fee as a share of what was paid', () => {
    expect(cancellationFee(510000, 20)).toBe(102000);
    expect(cancellationFee(204000, 20)).toBe(40800);
    expect(cancellationFee(333, 50)).toBe(167); // 166.5 rounds up
    expect(cancellationFee(0, 20)).toBe(0);
  });

  it('names the certificate file after the booking', () => {
    expect(certificateFileName('P-7K3M9Q')).toBe('pooja-certificate-P-7K3M9Q.pdf');
  });
});

describe('pooja notification links', () => {
  it('opens the booking from a notification', () => {
    expect(notificationTarget(`/pooja/bookings/${ID}`)).toEqual({
      pathname: '/pooja/bookings/[id]',
      params: { id: ID },
    });
    expect(notificationTarget('/pooja/bookings/not-an-id')).toBeNull();
  });
});
