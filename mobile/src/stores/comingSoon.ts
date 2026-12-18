import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface ComingSoonState {
  /** The "Coming soon" tile whose sheet is open; null when closed. */
  open: { key: string; label: string } | null;
  /** Keys of the tiles the user asked to be notified about. */
  interested: string[];
  show: (key: string, label: string) => void;
  close: () => void;
  notify: (key: string) => void;
}

export const useComingSoon = create<ComingSoonState>()(
  persist(
    (set) => ({
      open: null,
      interested: [],
      show: (key, label) => set({ open: { key, label } }),
      close: () => set({ open: null }),
      notify: (key) =>
        set((s) => ({
          open: null,
          interested: s.interested.includes(key) ? s.interested : [...s.interested, key],
        })),
    }),
    {
      name: 'coming-soon-interest',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ interested }) => ({ interested }),
    },
  ),
);
