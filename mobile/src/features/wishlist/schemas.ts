import { z } from 'zod';
import { CONSULTATION_MODES } from '@/features/consultations/schemas';

// Response shape of the wishlist endpoint (kept apart from the hooks so tests can load it).

export const WISHLIST_KINDS = ['pooja', 'consultation', 'product'] as const;
export type WishlistKind = (typeof WISHLIST_KINDS)[number];

export const wishlistItemSchema = z
  .object({
    kind: z.enum(WISHLIST_KINDS),
    itemId: z.string(),
    nameEn: z.string(),
    nameHi: z.string(),
    imageUrl: z.string().nullable(),
    pricePaise: z.number(),
    mrpPaise: z.number(),
    inStock: z.boolean(),
    durationMinutes: z.number().nullable(),
    mode: z.enum(CONSULTATION_MODES).nullable(),
    addedAt: z.string(),
  })
  // `id` lets the item go straight into a ResourceList.
  .transform((item) => ({ ...item, id: wishlistKey(item.kind, item.itemId) }));
export type WishlistItem = z.infer<typeof wishlistItemSchema>;

/** One key per saved thing, e.g. `product:7f3…`. */
export function wishlistKey(kind: WishlistKind, itemId: string): string {
  return `${kind}:${itemId}`;
}
