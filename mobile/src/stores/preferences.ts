import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import i18n, { type Language } from '@/i18n';

interface PreferencesState {
  /** null until the user picks a language on first launch. */
  language: Language | null;
  /** Skipped login: uses the app without an account (nothing is saved on the server). */
  guest: boolean;
  hydrated: boolean;
  setLanguage: (language: Language) => void;
  setGuest: (guest: boolean) => void;
}

export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      language: null,
      guest: false,
      hydrated: false,
      setLanguage: (language) => {
        void i18n.changeLanguage(language);
        set({ language });
      },
      setGuest: (guest) => set({ guest }),
    }),
    {
      name: 'preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ language, guest }) => ({ language, guest }),
      onRehydrateStorage: () => (state) => {
        if (state?.language) void i18n.changeLanguage(state.language);
        usePreferences.setState({ hydrated: true });
      },
    },
  ),
);
