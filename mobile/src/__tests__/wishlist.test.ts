import { wishlistItemSchema, wishlistKey } from '@/features/wishlist/schemas';

const base = {
  kind: 'product',
  itemId: 'abc',
  nameEn: 'Rudraksha',
  nameHi: 'रुद्राक्ष',
  imageUrl: null,
  pricePaise: 51500,
  mrpPaise: 60000,
  inStock: true,
  durationMinutes: null,
  mode: null,
  addedAt: '2026-12-18T10:00:00+00:00',
};

describe('wishlist schema', () => {
  it('parses an item and adds a stable id', () => {
    const item = wishlistItemSchema.parse(base);
    expect(item.id).toBe(wishlistKey('product', 'abc'));
  });

  it('parses a consultation with duration and mode', () => {
    const item = wishlistItemSchema.parse({
      ...base,
      kind: 'consultation',
      durationMinutes: 30,
      mode: 'video',
    });
    expect(item.mode).toBe('video');
  });

  it('rejects an unknown kind', () => {
    expect(wishlistItemSchema.safeParse({ ...base, kind: 'course' }).success).toBe(false);
  });
});
