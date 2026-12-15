import { z } from 'zod';
import { purposePaymentSchema } from '@/features/payments/schemas';

// Response shapes of the shop endpoints (kept apart from the hooks so tests can load them).

export const SHOP_ORDER_STATUSES = [
  'pendingPayment',
  'paid',
  'packed',
  'shipped',
  'delivered',
  'expired',
  'cancelled',
  'refunded',
] as const;
export type ShopOrderStatus = (typeof SHOP_ORDER_STATUSES)[number];

/** Most units of one product in a cart (the API enforces the same). */
export const MAX_QUANTITY_PER_LINE = 10;

export const categorySchema = z.object({
  id: z.string(),
  nameEn: z.string(),
  nameHi: z.string(),
  slug: z.string(),
  imageUrl: z.string().nullable(),
});
export type ShopCategory = z.infer<typeof categorySchema>;

export const productListItemSchema = z.object({
  id: z.string(),
  categoryId: z.string(),
  nameEn: z.string(),
  nameHi: z.string(),
  pricePaise: z.number(),
  mrpPaise: z.number(),
  imageUrl: z.string().nullable(),
  inStock: z.boolean(),
  isCertified: z.boolean(),
  isFeatured: z.boolean(),
});
export type ProductListItem = z.infer<typeof productListItemSchema>;

export const productPageSchema = z.object({
  items: z.array(productListItemSchema),
  page: z.number(),
  pageSize: z.number(),
  totalCount: z.number(),
});

export const productSchema = z.object({
  id: z.string(),
  categoryId: z.string(),
  nameEn: z.string(),
  nameHi: z.string(),
  descriptionEn: z.string().nullable(),
  descriptionHi: z.string().nullable(),
  benefitsEn: z.string().nullable(),
  benefitsHi: z.string().nullable(),
  sku: z.string(),
  pricePaise: z.number(),
  mrpPaise: z.number(),
  gstRatePercent: z.number(),
  availableQuantity: z.number(),
  weightGrams: z.number(),
  isCertified: z.boolean(),
  certificateInfo: z.string().nullable(),
  images: z.array(z.string()),
});
export type Product = z.infer<typeof productSchema>;

export const cartLineSchema = z.object({
  productId: z.string(),
  nameEn: z.string(),
  nameHi: z.string(),
  imageUrl: z.string().nullable(),
  unitPricePaise: z.number(),
  quantity: z.number(),
  lineTotalPaise: z.number(),
  availableQuantity: z.number(),
  isAvailable: z.boolean(),
});
export type CartLine = z.infer<typeof cartLineSchema>;

export const cartSchema = z.object({
  items: z.array(cartLineSchema),
  subtotalPaise: z.number(),
  shippingPaise: z.number(),
  taxPaise: z.number(),
  totalPaise: z.number(),
  freeShippingFromPaise: z.number(),
  canCheckout: z.boolean(),
});
export type Cart = z.infer<typeof cartSchema>;

export const addressSnapshotSchema = z.object({
  name: z.string(),
  phone: z.string(),
  line1: z.string(),
  line2: z.string().nullable(),
  city: z.string(),
  state: z.string(),
  pincode: z.string(),
  landmark: z.string().nullable(),
});
export type AddressSnapshot = z.infer<typeof addressSnapshotSchema>;

export const orderItemSchema = z.object({
  productId: z.string(),
  nameEn: z.string(),
  nameHi: z.string(),
  sku: z.string(),
  imageUrl: z.string().nullable(),
  unitPricePaise: z.number(),
  quantity: z.number(),
  lineTotalPaise: z.number(),
  gstRatePercent: z.number(),
  taxPaise: z.number(),
});

export const orderSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  status: z.enum(SHOP_ORDER_STATUSES),
  items: z.array(orderItemSchema),
  subtotalPaise: z.number(),
  shippingPaise: z.number(),
  taxPaise: z.number(),
  totalPaise: z.number(),
  address: addressSnapshotSchema.nullable(),
  notes: z.string().nullable(),
  courier: z.string().nullable(),
  trackingNumber: z.string().nullable(),
  cancelReason: z.string().nullable(),
  canCancel: z.boolean(),
  canPay: z.boolean(),
  expiresAt: z.string().nullable(),
  invoiceNumber: z.string().nullable(),
  timeline: z.array(z.object({ status: z.enum(SHOP_ORDER_STATUSES), at: z.string() })),
  payment: purposePaymentSchema.nullable(),
  createdAt: z.string(),
});
export type ShopOrder = z.infer<typeof orderSchema>;

export const orderListItemSchema = z.object({
  id: z.string(),
  orderNumber: z.string(),
  status: z.enum(SHOP_ORDER_STATUSES),
  totalPaise: z.number(),
  itemCount: z.number(),
  firstItemNameEn: z.string(),
  firstItemNameHi: z.string(),
  imageUrl: z.string().nullable(),
  createdAt: z.string(),
});
export type ShopOrderListItem = z.infer<typeof orderListItemSchema>;

export const orderPageSchema = z.object({
  items: z.array(orderListItemSchema),
  totalCount: z.number(),
});

/** Percent off MRP, rounded down; null when there is no discount. */
export function discountPercent(pricePaise: number, mrpPaise: number): number | null {
  if (mrpPaise <= pricePaise || mrpPaise <= 0) return null;
  const percent = Math.floor(((mrpPaise - pricePaise) * 100) / mrpPaise);
  return percent > 0 ? percent : null;
}

/** How much more to add for free shipping; null when shipping is already free or the cart empty. */
export function amountForFreeShipping(
  cart: Pick<Cart, 'subtotalPaise' | 'shippingPaise' | 'freeShippingFromPaise'>,
): number | null {
  if (cart.shippingPaise === 0 || cart.subtotalPaise === 0) return null;
  const missing = cart.freeShippingFromPaise - cart.subtotalPaise;
  return missing > 0 ? missing : null;
}

/** The furthest step of the delivery journey an order has reached (for the tracker). */
export const JOURNEY = ['paid', 'packed', 'shipped', 'delivered'] as const;
export function journeyIndex(status: ShopOrderStatus): number {
  return (JOURNEY as readonly string[]).indexOf(status);
}

/** "Invoice-JK-2026-000010.pdf" (only safe file-name characters). */
export function invoiceFileName(invoiceNumber: string): string {
  return `Invoice-${invoiceNumber.replace(/[^A-Za-z0-9-]/g, '-')}.pdf`;
}
