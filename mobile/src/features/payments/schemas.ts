import { z } from 'zod';

// Response shapes of the payment endpoints (kept apart from the hooks so tests can load them).

export const PAYMENT_STATUSES = [
  'created',
  'authorized',
  'captured',
  'failed',
  'refunded',
  'partiallyRefunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_PURPOSES = ['consultation', 'shopOrder', 'pooja'] as const;
export type PaymentPurpose = (typeof PAYMENT_PURPOSES)[number];

export const REFUND_STATUSES = ['pending', 'processed', 'failed'] as const;

export const checkoutSchema = z.object({
  paymentId: z.string(),
  keyId: z.string(),
  orderId: z.string(),
  amountPaise: z.number(),
  currency: z.string(),
  name: z.string(),
  description: z.string(),
  prefill: z.object({
    name: z.string().nullable(),
    email: z.string().nullable(),
    contact: z.string(),
  }),
});
export type Checkout = z.infer<typeof checkoutSchema>;

export const paymentSchema = z.object({
  id: z.string(),
  purposeType: z.enum(PAYMENT_PURPOSES),
  purposeId: z.string(),
  description: z.string(),
  amountPaise: z.number(),
  currency: z.string(),
  status: z.enum(PAYMENT_STATUSES),
  method: z.string().nullable(),
  refundedPaise: z.number(),
  refundPending: z.boolean(),
  invoiceNumber: z.string().nullable(),
  createdAt: z.string(),
  capturedAt: z.string().nullable(),
});
export type Payment = z.infer<typeof paymentSchema>;

export const paymentDetailSchema = z.object({
  payment: paymentSchema,
  receipt: z
    .object({
      invoiceNumber: z.string().nullable(),
      sellerName: z.string().nullable(),
      sellerAddress: z.string().nullable(),
      gstin: z.string().nullable(),
    })
    .nullable(),
  refunds: z.array(
    z.object({
      amountPaise: z.number(),
      status: z.enum(REFUND_STATUSES),
      createdAt: z.string(),
      processedAt: z.string().nullable(),
    }),
  ),
});
export type PaymentDetail = z.infer<typeof paymentDetailSchema>;

export const paymentPageSchema = z.object({
  items: z.array(paymentSchema),
  totalCount: z.number(),
});

/** The payment of a booking or order, as the purpose's own endpoints return it. */
export const purposePaymentSchema = z.object({
  id: z.string(),
  status: z.enum(PAYMENT_STATUSES),
  amountPaise: z.number(),
  refundedPaise: z.number(),
  refundPending: z.boolean(),
});
export type PurposePayment = z.infer<typeof purposePaymentSchema>;

/** Money has been taken (refunds may have followed). */
export function isPaid(status: PaymentStatus): boolean {
  return status === 'captured' || status === 'refunded' || status === 'partiallyRefunded';
}

/** What the refund line on a booking or payment should say, if anything. */
export function refundState(
  payment: Pick<PurposePayment, 'refundedPaise' | 'refundPending' | 'amountPaise'>,
): 'pending' | 'full' | 'partial' | null {
  if (payment.refundPending) return 'pending';
  if (payment.refundedPaise <= 0) return null;
  return payment.refundedPaise >= payment.amountPaise ? 'full' : 'partial';
}
