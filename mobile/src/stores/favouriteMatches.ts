import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface FavouriteMatchesState {
  /** Ids of saved matches marked as favourite, on this device. */
  ids: string[];
  toggle: (id: string) => void;
  remove: (id: string) => void;
}

/** Favourite matches are kept on the device; the API has no favourite flag for a match. */
export const useFavouriteMatches = create<FavouriteMatchesState>()(
  persist(
    (set) => ({
      ids: [],
      toggle: (id) =>
        set(({ ids }) => ({
          ids: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
        })),
      remove: (id) => set(({ ids }) => ({ ids: ids.filter((x) => x !== id) })),
    }),
    {
      name: 'favourite-matches',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ ids }) => ({ ids }),
    },
  ),
);
