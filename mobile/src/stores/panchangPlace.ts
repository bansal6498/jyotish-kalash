import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { PanchangPlace } from '@/features/astrology/api';

interface PanchangPlaceState {
  /** The city picked for the Panchang; null until the user picks one. */
  place: PanchangPlace | null;
  setPlace: (place: PanchangPlace | null) => void;
}

export const usePanchangPlace = create<PanchangPlaceState>()(
  persist(
    (set) => ({
      place: null,
      setPlace: (place) => set({ place }),
    }),
    {
      name: 'panchang-place',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ place }) => ({ place }),
    },
  ),
);
