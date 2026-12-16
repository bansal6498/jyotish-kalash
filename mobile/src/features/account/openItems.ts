import { z } from 'zod';
import { ApiError } from '@/lib/api';

/** A paid booking or order that is not finished yet; the API refuses deletion while any exist. */
export const openItemSchema = z.object({
  type: z.enum(['consultation', 'shopOrder', 'pooja']),
  id: z.string(),
  number: z.string(),
});
export type OpenItem = z.infer<typeof openItemSchema>;

/** The open items from a 409 `account.open_items` response, or null for any other error. */
export function openItemsFrom(error: unknown): OpenItem[] | null {
  if (!(error instanceof ApiError) || error.code !== 'account.open_items') return null;
  const parsed = z.array(openItemSchema).safeParse(error.problem.items);
  return parsed.success ? parsed.data : [];
}
