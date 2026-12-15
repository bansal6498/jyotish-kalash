import { bookingSchema } from '@/features/consultations/schemas';
import {
  checkoutSchema,
  isPaid,
  paymentDetailSchema,
  refundState,
} from '@/features/payments/schemas';
import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import type { TFunction } from 'i18next';

jest.mock('@/lib/env', () => ({
  env: { apiUrl: 'http://api.test', appEnv: 'development', firebaseConfigured: false },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: () => Promise.resolve(null),
  setItemAsync: () => Promise.resolve(),
  deleteItemAsync: () => Promise.resolve(),
}));

const t = ((key: string) => key) as unknown as TFunction;

describe('isPaid', () => {
  it('counts captured and refunded payments as paid', () => {
    expect(isPaid('captured')).toBe(true);
    expect(isPaid('refunded')).toBe(true);
    expect(isPaid('partiallyRefunded')).toBe(true);
  });

  it('does not count open or failed payments', () => {
    expect(isPaid('created')).toBe(false);
    expect(isPaid('authorized')).toBe(false);
    expect(isPaid('failed')).toBe(false);
  });
});

describe('refundState', () => {
  const base = { amountPaise: 50000, refundedPaise: 0, refundPending: false };

  it('is empty when nothing is refunded', () => {
    expect(refundState(base)).toBeNull();
  });

  it('shows a pending refund first', () => {
    expect(refundState({ ...base, refundedPaise: 20000, refundPending: true })).toBe('pending');
  });

  it('tells full and part refunds apart', () => {
    expect(refundState({ ...base, refundedPaise: 50000 })).toBe('full');
    expect(refundState({ ...base, refundedPaise: 20000 })).toBe('partial');
  });
});

describe('payment schemas', () => {
  it('reads a checkout', () => {
    const checkout = checkoutSchema.parse({
      paymentId: '0b9b5a2e-3c1f-4f53-9d2f-1c1c4a9e7a10',
      keyId: 'rzp_test_abc',
      orderId: 'order_ABC123',
      amountPaise: 110000,
      currency: 'INR',
      name: 'Jyotish Kalash',
      description: 'Career consultation · JKC-000123',
      prefill: { name: null, email: null, contact: '+919999999999' },
    });
    expect(checkout.amountPaise).toBe(110000);
  });

  it('reads a payment with its refunds', () => {
    const detail = paymentDetailSchema.parse({
      payment: {
        id: 'p1',
        purposeType: 'consultation',
        purposeId: 'b1',
        description: 'Career consultation · JKC-000123',
        amountPaise: 110000,
        currency: 'INR',
        status: 'refunded',
        method: 'upi',
        refundedPaise: 110000,
        refundPending: false,
        invoiceNumber: 'JK/2026-27/000001',
        createdAt: '2026-12-09T10:00:00+05:30',
        capturedAt: '2026-12-09T10:01:00+05:30',
      },
      receipt: {
        invoiceNumber: 'JK/2026-27/000001',
        sellerName: null,
        sellerAddress: null,
        gstin: null,
      },
      refunds: [
        {
          amountPaise: 110000,
          status: 'processed',
          createdAt: '2026-12-09T12:00:00+05:30',
          processedAt: '2026-12-09T12:05:00+05:30',
        },
      ],
    });
    expect(refundState(detail.payment)).toBe('full');
  });
});

describe('booking payment', () => {
  const booking = {
    id: 'b1',
    bookingNumber: 'JKC-000123',
    type: { id: 't1', nameEn: 'Career', nameHi: 'करियर', durationMinutes: 30 },
    mode: 'video',
    startAt: '2026-12-12T11:00:00+05:30',
    endAt: '2026-12-12T11:30:00+05:30',
    pricePaise: 110000,
    status: 'pendingPayment',
    question: null,
    birthProfile: null,
    astrologerNameEn: 'Pandit Ji',
    astrologerNameHi: 'पंडित जी',
    meetLink: null,
    joinOpensAt: '2026-12-12T10:45:00+05:30',
    holdExpiresAt: '2026-12-09T10:15:00+05:30',
    canCancel: true,
    cancelUntil: '2026-12-11T11:00:00+05:30',
    canReschedule: false,
    rescheduleUntil: '2026-12-11T11:00:00+05:30',
    reschedulesLeft: 2,
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-12-09T10:00:00+05:30',
  };

  it('works with older API replies that have no payment', () => {
    expect(bookingSchema.parse(booking).payment).toBeUndefined();
  });

  it('reads the payment of a booking', () => {
    const parsed = bookingSchema.parse({
      ...booking,
      payment: {
        id: 'p1',
        status: 'captured',
        amountPaise: 110000,
        refundedPaise: 0,
        refundPending: true,
      },
    });
    expect(parsed.payment?.refundPending).toBe(true);
  });
});

describe('payment errors', () => {
  it('maps API payment codes to their own message', () => {
    const error = new ApiError(409, 'Conflict', 'payment.not_payable');
    expect(errorMessage(error, t)).toBe('payments.errors.not_payable');
  });
});
