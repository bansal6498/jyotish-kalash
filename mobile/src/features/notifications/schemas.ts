import { z } from 'zod';

// Response shapes of the notification endpoints (kept apart from the hooks so tests can load them).

export const NOTIFICATION_CATEGORIES = ['consultation', 'payment', 'updates', 'marketing'] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const notificationSchema = z.object({
  id: z.string(),
  type: z.string(),
  category: z.enum(NOTIFICATION_CATEGORIES),
  titleEn: z.string(),
  titleHi: z.string(),
  bodyEn: z.string(),
  bodyHi: z.string(),
  /** Expo Router path to open on tap, e.g. /consultations/{id}. */
  path: z.string().nullable(),
  sentAt: z.string(),
  readAt: z.string().nullable(),
});
export type AppNotification = z.infer<typeof notificationSchema>;

export const notificationPageSchema = z.object({
  items: z.array(notificationSchema),
  page: z.number(),
  pageSize: z.number(),
  totalCount: z.number(),
});

export const unreadCountSchema = z.object({ count: z.number() });

export const notificationSettingsSchema = z.object({
  consultation: z.boolean(),
  payment: z.boolean(),
  updates: z.boolean(),
  marketing: z.boolean(),
});
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;

/** The user's language picks the stored title and body. */
export function notificationText(n: AppNotification, language: string) {
  return language === 'hi'
    ? { title: n.titleHi, body: n.bodyHi }
    : { title: n.titleEn, body: n.bodyEn };
}
