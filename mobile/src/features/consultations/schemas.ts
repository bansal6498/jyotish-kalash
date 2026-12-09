import { z } from 'zod';
import { purposePaymentSchema } from '@/features/payments/schemas';

// Response shapes of the consultation endpoints (kept apart from the hooks so tests can load them).

export const CONSULTATION_MODES = ['audio', 'video'] as const;
export type ConsultationMode = (typeof CONSULTATION_MODES)[number];

export const BOOKING_STATUSES = [
  'pendingPayment',
  'confirmed',
  'completed',
  'cancelled',
  'noShow',
  'expired',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const consultationTypeSchema = z.object({
  id: z.string(),
  nameEn: z.string(),
  nameHi: z.string(),
  durationMinutes: z.number(),
  mode: z.enum(CONSULTATION_MODES),
  pricePaise: z.number(),
});
export type ConsultationType = z.infer<typeof consultationTypeSchema>;

export const catalogSchema = z.object({
  astrologer: z
    .object({
      id: z.string(),
      displayNameEn: z.string(),
      displayNameHi: z.string(),
      bioEn: z.string().nullable(),
      bioHi: z.string().nullable(),
      photoUrl: z.string().nullable(),
      languages: z.array(z.string()),
    })
    .nullable(),
  types: z.array(consultationTypeSchema),
  rules: z
    .object({
      minNoticeHours: z.number(),
      maxDaysAhead: z.number(),
      holdMinutes: z.number(),
      cancelBeforeHours: z.number(),
      rescheduleBeforeHours: z.number(),
      maxReschedules: z.number(),
    })
    .nullable(),
});
export type ConsultationCatalog = z.infer<typeof catalogSchema>;

export const slotDaySchema = z.object({
  date: z.string(), // YYYY-MM-DD (IST)
  slots: z.array(z.object({ startAt: z.string(), endAt: z.string() })),
});
export type SlotDay = z.infer<typeof slotDaySchema>;

export const bookingSchema = z.object({
  id: z.string(),
  bookingNumber: z.string(),
  type: z.object({
    id: z.string(),
    nameEn: z.string(),
    nameHi: z.string(),
    durationMinutes: z.number(),
  }),
  mode: z.enum(CONSULTATION_MODES),
  startAt: z.string(),
  endAt: z.string(),
  pricePaise: z.number(),
  status: z.enum(BOOKING_STATUSES),
  question: z.string().nullable(),
  birthProfile: z.object({ id: z.string(), name: z.string(), label: z.string() }).nullable(),
  astrologerNameEn: z.string(),
  astrologerNameHi: z.string(),
  meetLink: z.string().nullable(),
  joinOpensAt: z.string(),
  holdExpiresAt: z.string().nullable(),
  canCancel: z.boolean(),
  cancelUntil: z.string(),
  canReschedule: z.boolean(),
  rescheduleUntil: z.string(),
  reschedulesLeft: z.number(),
  cancelledAt: z.string().nullable(),
  cancelReason: z.string().nullable(),
  createdAt: z.string(),
  /** The latest payment for this booking; null before one is started. */
  payment: purposePaymentSchema.nullable().optional(),
});
export type Booking = z.infer<typeof bookingSchema>;

export const bookingPageSchema = z.object({
  items: z.array(bookingSchema),
  totalCount: z.number(),
});
