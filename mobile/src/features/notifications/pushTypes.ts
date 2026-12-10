/** What the app reads from a push message. */
export interface PushPayload {
  /** Expo Router path to open (data.path). */
  path: string | null;
  /** Inbox entry id (data.notificationId). */
  notificationId: string | null;
  /** data.type, e.g. "bookingConfirmed". */
  type: string | null;
  /** Shown text; only present for messages that arrive while the app is open. */
  title: string | null;
  body: string | null;
}

export interface PushEvents {
  onTokenRefresh: (listener: (token: string) => void) => () => void;
  /** A push that arrives while the app is open (the system shows nothing then). */
  onMessage: (listener: (payload: PushPayload) => void) => () => void;
  /** A notification tapped while the app was in the background. */
  onOpened: (listener: (payload: PushPayload) => void) => () => void;
}
