import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { showToast } from '@/components/Toast';
import { wishlistItemSchema, wishlistKey, type WishlistKind } from '@/features/wishlist/schemas';
import { apiRequest } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { usePreferences } from '@/stores/preferences';
import { useSignedIn } from '@/stores/session';

export * from '@/features/wishlist/schemas';

export const wishlistKeys = { all: ['wishlist'] as const };

const MUTATION_KEY = ['wishlist', 'toggle'] as const;

export function useWishlist() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: wishlistKeys.all,
    queryFn: ({ signal }) => apiRequest('/me/wishlist', z.array(wishlistItemSchema), { signal }),
    enabled: signedIn,
  });
}

interface ToggleVariables {
  kind: WishlistKind;
  itemId: string;
  /** True to save, false to remove. */
  save: boolean;
}

/**
 * Whether things are saved, and a way to flip them. A tap shows at once (the change in flight counts
 * as done) and is put right by the refetch if the API refuses. Guests are sent to log in instead.
 */
export function useWishlistToggle() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const signedIn = useSignedIn();
  const logIn = usePreferences((s) => s.setGuest);
  const saved = useWishlist().data;
  const pending = useMutationState({
    filters: { mutationKey: MUTATION_KEY, status: 'pending' },
    select: (m) => m.state.variables as ToggleVariables,
  });

  const mutation = useMutation({
    mutationKey: MUTATION_KEY,
    mutationFn: ({ kind, itemId, save }: ToggleVariables) =>
      apiRequest(`/me/wishlist/${kind}/${itemId}`, null, { method: save ? 'PUT' : 'DELETE' }),
    onError: (error) => showToast(errorMessage(error, t), 'error'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: wishlistKeys.all }),
  });

  const keys = new Set((saved ?? []).map((i) => wishlistKey(i.kind, i.itemId)));
  for (const p of pending) {
    const key = wishlistKey(p.kind, p.itemId);
    if (p.save) keys.add(key);
    else keys.delete(key);
  }

  return {
    isSaved: (kind: WishlistKind, itemId: string) => keys.has(wishlistKey(kind, itemId)),
    toggle: (kind: WishlistKind, itemId: string) => {
      if (!signedIn) {
        logIn(false);
        return;
      }
      mutation.mutate({ kind, itemId, save: !keys.has(wishlistKey(kind, itemId)) });
    },
  };
}
