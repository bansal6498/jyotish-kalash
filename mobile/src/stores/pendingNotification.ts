import { create } from 'zustand';

/**
 * The screen a tapped notification wants to open. A tap can arrive before the app is signed in and
 * ready (killed app: the splash, the stored session), so it waits here until the signed-in area
 * mounts and opens it.
 */
interface PendingNotificationState {
  target: { path: string; notificationId: string | null } | null;
  set: (target: { path: string; notificationId: string | null }) => void;
  clear: () => void;
}

export const usePendingNotification = create<PendingNotificationState>()((set) => ({
  target: null,
  set: (target) => set({ target }),
  clear: () => set({ target: null }),
}));
