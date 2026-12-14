import type { TFunction } from 'i18next';
import { notificationTarget } from '@/features/notifications/targets';
import {
  amountForFreeShipping,
  cartSchema,
  discountPercent,
  invoiceFileName,
  journeyIndex,
  orderSchema,
  productPageSchema,
  productSchema,
} from '@/features/shop/schemas';
import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';

jest.mock('@/lib/env', () => ({
  env: { apiUrl: 'http://api.test', appEnv: 'development', firebaseConfigured: false },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: () => Promise.resolve(null),
  setItemAsync: () => Promise.resolve(),
  deleteItemAsync: () => Promise.resolve(),
}));

const t = ((key: string) => key) as unknown as TFunction;
const ID = '0193c8a4-1111-7000-8000-000000000001';

describe('shop response shapes', () => {
  it('parses a product page and a product', () => {
    const item = {
      id: ID,
      categoryId: ID,
      nameEn: 'Yellow Sapphire',
      nameHi: 'पुखराज',
      pricePaise: 515000,
      mrpPaise: 600000,
      imageUrl: null,
      inStock: true,
      isCertified: true,
      isFeatured: false,
    };
    expect(
      productPageSchema.parse({ items: [item], page: 1, pageSize: 20, totalCount: 1 }).items,
    ).toHaveLength(1);
    expect(
      productSchema.parse({
        ...item,
        descriptionEn: null,
        descriptionHi: null,
        benefitsEn: 'Strengthens Jupiter.',
        benefitsHi: null,
        sku: 'YS-525',
        gstRatePercent: 3,
        availableQuantity: 5,
        weightGrams: 2,
        certificateInfo: null,
        images: ['https://cdn.test/a.jpg'],
      }).availableQuantity,
    ).toBe(5);
  });

  it('parses a cart and an order with its timeline and payment', () => {
    const cart = cartSchema.parse({
      items: [
        {
          productId: ID,
          nameEn: 'Mala',
          nameHi: 'माला',
          imageUrl: null,
          unitPricePaise: 103000,
          quantity: 2,
          lineTotalPaise: 206000,
          availableQuantity: 5,
          isAvailable: true,
        },
      ],
      subtotalPaise: 206000,
      shippingPaise: 0,
      taxPaise: 6000,
      totalPaise: 206000,
      freeShippingFromPaise: 99900,
      canCheckout: true,
    });
    expect(cart.canCheckout).toBe(true);

    const order = orderSchema.parse({
      id: ID,
      orderNumber: 'JK-SO-2026-000001',
      status: 'shipped',
      items: [
        {
          productId: ID,
          nameEn: 'Mala',
          nameHi: 'माला',
          sku: 'RM-1',
          imageUrl: null,
          unitPricePaise: 103000,
          quantity: 2,
          lineTotalPaise: 206000,
          gstRatePercent: 3,
          taxPaise: 6000,
        },
      ],
      subtotalPaise: 206000,
      shippingPaise: 0,
      taxPaise: 6000,
      totalPaise: 206000,
      address: {
        name: 'Asha',
        phone: '+919876543210',
        line1: '12 MG Road',
        line2: null,
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302001',
        landmark: null,
      },
      notes: null,
      courier: 'India Post',
      trackingNumber: 'EK123456789IN',
      cancelReason: null,
      canCancel: false,
      canPay: false,
      expiresAt: null,
      invoiceNumber: 'JK-2026-000010',
      timeline: [
        { status: 'paid', at: '2026-12-14T10:00:00Z' },
        { status: 'shipped', at: '2026-12-15T10:00:00Z' },
      ],
      payment: {
        id: ID,
        status: 'captured',
        amountPaise: 206000,
        refundedPaise: 0,
        refundPending: false,
      },
      createdAt: '2026-12-14T09:55:00Z',
    });
    expect(order.timeline).toHaveLength(2);
  });

  it('rejects an unknown order status', () => {
    expect(() => orderSchema.shape.status.parse('lost')).toThrow();
  });
});

describe('shop helpers', () => {
  it('rounds the discount down and hides tiny or no discounts', () => {
    expect(discountPercent(515000, 600000)).toBe(14);
    expect(discountPercent(600000, 600000)).toBeNull();
    expect(discountPercent(99900, 100000)).toBeNull();
  });

  it('tells how much more buys free shipping', () => {
    const rule = { freeShippingFromPaise: 99900 };
    expect(amountForFreeShipping({ ...rule, subtotalPaise: 50000, shippingPaise: 9900 })).toBe(
      49900,
    );
    expect(amountForFreeShipping({ ...rule, subtotalPaise: 120000, shippingPaise: 0 })).toBeNull();
    expect(amountForFreeShipping({ ...rule, subtotalPaise: 0, shippingPaise: 0 })).toBeNull();
  });

  it('places statuses on the delivery journey', () => {
    expect(journeyIndex('paid')).toBe(0);
    expect(journeyIndex('delivered')).toBe(3);
    expect(journeyIndex('pendingPayment')).toBe(-1);
    expect(journeyIndex('refunded')).toBe(-1);
  });

  it('makes a safe invoice file name', () => {
    expect(invoiceFileName('JK/2026/000010')).toBe('Invoice-JK-2026-000010.pdf');
  });
});

describe('shop links and errors', () => {
  it('opens shop order notifications on the order screen', () => {
    expect(notificationTarget(`/shop/orders/${ID}`)).toEqual({
      pathname: '/shop/orders/[id]',
      params: { id: ID },
    });
    expect(notificationTarget('/shop/orders/not-an-id')).toBeNull();
  });

  it('has its own message for shop rule errors', () => {
    const error = new ApiError(409, 'Conflict', 'shop.insufficient_stock', {});
    expect(errorMessage(error, t)).toBe('shop.errors.insufficient_stock');
  });
});
