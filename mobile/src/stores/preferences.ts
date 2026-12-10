import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import i18n, { type Language } from '@/i18n';

interface PreferencesState {
  /** null until the user picks a language on first launch. */
  language: Language | null;
  /** Skipped login: uses the app without an account (nothing is saved on the server). */
  guest: boolean;
  /** Android folder (Storage Access Framework tree URI) the user picked for Kundli PDFs. */
  pdfFolderUri: string | null;
  /** The "turn on notifications?" question was shown (once, after the first paid booking). */
  pushPrompted: boolean;
  hydrated: boolean;
  setLanguage: (language: Language) => void;
  setGuest: (guest: boolean) => void;
  setPdfFolderUri: (uri: string | null) => void;
  setPushPrompted: (prompted: boolean) => void;
}

export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      language: null,
      guest: false,
      pdfFolderUri: null,
      pushPrompted: false,
      hydrated: false,
      setLanguage: (language) => {
        void i18n.changeLanguage(language);
        set({ language });
      },
      setGuest: (guest) => set({ guest }),
      setPdfFolderUri: (pdfFolderUri) => set({ pdfFolderUri }),
      setPushPrompted: (pushPrompted) => set({ pushPrompted }),
    }),
    {
      name: 'preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ language, guest, pdfFolderUri, pushPrompted }) => ({
        language,
        guest,
        pdfFolderUri,
        pushPrompted,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.language) void i18n.changeLanguage(state.language);
        usePreferences.setState({ hydrated: true });
      },
    },
  ),
);
