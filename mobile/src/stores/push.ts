import { create } from 'zustand';
import { hasPushPermission, requestPushPermission } from '@/features/notifications/push';

interface PushState {
  /** Whether the system lets the app show notifications; null until checked. */
  granted: boolean | null;
  refresh: () => Promise<void>;
  /** Shows the system prompt. Returns whether notifications are now allowed. */
  request: () => Promise<boolean>;
}

export const usePush = create<PushState>()((set) => ({
  granted: null,
  refresh: async () => {
    set({ granted: await hasPushPermission().catch(() => false) });
  },
  request: async () => {
    const granted = await requestPushPermission().catch(() => false);
    set({ granted });
    return granted;
  },
}));
