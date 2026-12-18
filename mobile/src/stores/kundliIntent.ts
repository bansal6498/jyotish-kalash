import { create } from 'zustand';

interface KundliIntentState {
  /** Kundli tab the next generated Kundli should open on (set by Home shortcuts); null = default. */
  section: string | null;
  set: (section: string) => void;
  /** Read the intent and clear it, so it never lingers into a later visit to the Kundli tab. */
  take: () => string | null;
}

// A plain store, not a route param: params stay on the tab's route and come back on the next visit.
export const useKundliIntent = create<KundliIntentState>()((set, get) => ({
  section: null,
  set: (section) => set({ section }),
  take: () => {
    const { section } = get();
    set({ section: null });
    return section;
  },
}));
