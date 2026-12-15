import { z } from 'zod';
import { PAYMENT_STATUSES } from '@/features/payments/schemas';

// Response shapes of the pooja endpoints (kept apart from the hooks so tests can load them).

export const POOJA_BOOKING_STATUSES = [
  'pendingPayment',
  'advancePaid',
  'fullyPaid',
  'scheduled',
  'completed',
  'cancelled',
  'refunded',
  'expired',
] as const;
export type PoojaBookingStatus = (typeof POOJA_BOOKING_STATUSES)[number];

export const poojaPlaceSchema = z.object({
  id: z.string(),
  nameEn: z.string(),
  nameHi: z.string(),
  pricePaise: z.number(),
});
export type PoojaPlace = z.infer<typeof poojaPlaceSchema>;

export const poojaListItemSchema = z.object({
  id: z.string(),
  nameEn: z.string(),
  nameHi: z.string(),
  imageUrl: z.string().nullable(),
  fromPricePaise: z.number(),
  durationEn: z.string().nullable(),
  durationHi: z.string().nullable(),
  placeCount: z.number(),
});
export type PoojaListItem = z.infer<typeof poojaListItemSchema>;

export const poojaSchema = z.object({
  id: z.string(),
  nameEn: z.string(),
  nameHi: z.string(),
  descriptionEn: z.string().nullable(),
  descriptionHi: z.string().nullable(),
  benefitsEn: z.string().nullable(),
  benefitsHi: z.string().nullable(),
  imageUrl: z.string().nullable(),
  durationEn: z.string().nullable(),
  durationHi: z.string().nullable(),
  places: z.array(poojaPlaceSchema),
  advanceEnabled: z.boolean(),
  advancePercent: z.number(),
  cancellationFeePercent: z.number(),
  maxParticipants: z.number(),
  minDaysAhead: z.number(),
});
export type Pooja = z.infer<typeof poojaSchema>;

export const participantSchema = z.object({
  name: z.string(),
  dateOfBirth: z.string(), // YYYY-MM-DD
  birthTime: z.string(), // HH:mm
  birthPlace: z.string(),
  fatherName: z.string(),
  grandfatherName: z.string(),
  gotra: z.string(),
});
export type Participant = z.infer<typeof participantSchema>;

export const bookingPaymentSchema = z.object({
  paymentId: z.string(),
  amountPaise: z.number(),
  refundedPaise: z.number(),
  status: z.enum(PAYMENT_STATUSES),
  invoiceNumber: z.string().nullable(),
  paidAt: z.string().nullable(),
});

export const poojaBookingSchema = z.object({
  id: z.string(),
  bookingNumber: z.string(),
  status: z.enum(POOJA_BOOKING_STATUSES),
  poojaId: z.string(),
  placeId: z.string(),
  poojaNameEn: z.string(),
  poojaNameHi: z.string(),
  placeNameEn: z.string(),
  placeNameHi: z.string(),
  imageUrl: z.string().nullable(),
  participants: z.array(participantSchema),
  sankalpText: z.string().nullable(),
  preferredDate: z.string().nullable(),
  poojaDate: z.string().nullable(),
  muhuratText: z.string().nullable(),
  pricePaise: z.number(),
  payAdvance: z.boolean(),
  advancePaise: z.number(),
  paidPaise: z.number(),
  balancePaise: z.number(),
  nextPaymentPaise: z.number(),
  canPay: z.boolean(),
  canCancel: z.boolean(),
  cancellationFeePercent: z.number(),
  cancellationFeePaise: z.number(),
  cancelReason: z.string().nullable(),
  certificateAvailable: z.boolean(),
  canRebook: z.boolean(),
  expiresAt: z.string().nullable(),
  payments: z.array(bookingPaymentSchema),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
});
export type PoojaBooking = z.infer<typeof poojaBookingSchema>;

export const poojaBookingListItemSchema = z.object({
  id: z.string(),
  bookingNumber: z.string(),
  status: z.enum(POOJA_BOOKING_STATUSES),
  poojaNameEn: z.string(),
  poojaNameHi: z.string(),
  placeNameEn: z.string(),
  placeNameHi: z.string(),
  imageUrl: z.string().nullable(),
  poojaDate: z.string().nullable(),
  pricePaise: z.number(),
  balancePaise: z.number(),
  createdAt: z.string(),
});
export type PoojaBookingListItem = z.infer<typeof poojaBookingListItemSchema>;

export const poojaBookingPageSchema = z.object({
  items: z.array(poojaBookingListItemSchema),
  page: z.number(),
  pageSize: z.number(),
  totalCount: z.number(),
});

/** What the user keeps back if they cancel now: the fee is a share of what was paid (rounded to the paisa). */
export function cancellationFee(paidPaise: number, feePercent: number): number {
  return Math.round((paidPaise * feePercent) / 100);
}

/** The advance the API will ask for: the percent of the price rounded up to whole rupees, below the full price. */
export function advanceAmount(pricePaise: number, percent: number): number {
  if (pricePaise <= 0) return 0;
  const rupees = Math.ceil((pricePaise * percent) / 100 / 100) * 100;
  return Math.min(rupees, pricePaise - 1);
}

/** "pooja-certificate-P-4KQ7ZD.pdf" */
export function certificateFileName(bookingNumber: string): string {
  return `pooja-certificate-${bookingNumber.replace(/[^A-Za-z0-9-]/g, '')}.pdf`;
}
