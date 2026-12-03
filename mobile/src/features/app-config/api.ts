import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { apiRequest } from '@/lib/api';

/** Public app configuration (GET /app-config): support contact, links, maintenance, minimum version. */
export const appConfigSchema = z.object({
  support: z.object({
    phone: z.string().nullable(),
    email: z.string().nullable(),
    whatsApp: z.string().nullable(),
  }),
  links: z.object({
    playStore: z.string().nullable(),
    website: z.string().nullable(),
    privacyPolicy: z.string().nullable(),
    terms: z.string().nullable(),
  }),
  maintenance: z.object({
    enabled: z.boolean(),
    messageEn: z.string().nullable(),
    messageHi: z.string().nullable(),
  }),
  minAppVersion: z.string().nullable(),
});
export type AppConfig = z.infer<typeof appConfigSchema>;

export const appConfigKey = ['app-config'] as const;

export function useAppConfig() {
  return useQuery({
    queryKey: appConfigKey,
    queryFn: ({ signal }) => apiRequest('/app-config', appConfigSchema, { auth: false, signal }),
    // The owner changes these rarely; the server caches for a minute.
    staleTime: 5 * 60_000,
    meta: { persist: true },
  });
}

/** Opens WhatsApp for an E.164 number (+919876543210 → https://wa.me/919876543210). */
export function whatsAppUrl(e164: string): string {
  return `https://wa.me/${e164.replace(/\D/g, '')}`;
}
