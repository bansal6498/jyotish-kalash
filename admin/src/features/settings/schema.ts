import { z } from 'zod';
import type { AppSettings } from '@/features/settings/api';

const digits = (value: string) => value.replace(/\D/g, '');

/** 10 digits after an optional +91 / 91 / 0 prefix (mobile or landline with STD code), like the API. */
function nationalNumber(value: string): string {
  const d = digits(value);
  if (d.length === 12 && d.startsWith('91')) return d.slice(2);
  if (d.length === 11 && d.startsWith('0')) return d.slice(1);
  return d;
}

const optional = (schema: z.ZodType<string, string>) => z.union([z.literal(''), schema]);

const httpsUrl = z
  .string()
  .trim()
  .max(500, 'validation.url')
  .refine((value) => {
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'validation.url');

export const settingsSchema = z
  .object({
    supportPhone: optional(
      z.string().refine((v) => /^[1-9]\d{9}$/.test(nationalNumber(v)), 'validation.phone'),
    ),
    supportWhatsApp: optional(
      z.string().refine((v) => /^[6-9]\d{9}$/.test(nationalNumber(v)), 'validation.mobile'),
    ),
    supportEmail: optional(z.email('validation.email').max(256, 'validation.email')),
    playStoreUrl: optional(httpsUrl),
    websiteUrl: optional(httpsUrl),
    privacyPolicyUrl: optional(httpsUrl),
    termsUrl: optional(httpsUrl),
    maintenanceEnabled: z.boolean(),
    maintenanceMessageEn: z.string().max(500, 'validation.messageLength'),
    maintenanceMessageHi: z.string().max(500, 'validation.messageLength'),
    minAppVersion: optional(
      z
        .string()
        .trim()
        .regex(/^\d{1,4}\.\d{1,4}\.\d{1,6}$/, 'validation.version'),
    ),
  })
  .superRefine((values, ctx) => {
    if (!values.maintenanceEnabled) return;
    for (const field of ['maintenanceMessageEn', 'maintenanceMessageHi'] as const) {
      if (!values[field].trim())
        ctx.addIssue({ code: 'custom', path: [field], message: 'validation.maintenanceMessage' });
    }
  });

export type SettingsValues = z.infer<typeof settingsSchema>;

export const SETTINGS_FIELDS = [
  'supportPhone',
  'supportWhatsApp',
  'supportEmail',
  'playStoreUrl',
  'websiteUrl',
  'privacyPolicyUrl',
  'termsUrl',
  'maintenanceEnabled',
  'maintenanceMessageEn',
  'maintenanceMessageHi',
  'minAppVersion',
] as const satisfies readonly (keyof SettingsValues)[];

export function toFormValues(s: AppSettings): SettingsValues {
  return {
    supportPhone: s.supportPhone ?? '',
    supportWhatsApp: s.supportWhatsApp ?? '',
    supportEmail: s.supportEmail ?? '',
    playStoreUrl: s.playStoreUrl ?? '',
    websiteUrl: s.websiteUrl ?? '',
    privacyPolicyUrl: s.privacyPolicyUrl ?? '',
    termsUrl: s.termsUrl ?? '',
    maintenanceEnabled: s.maintenanceEnabled,
    maintenanceMessageEn: s.maintenanceMessageEn ?? '',
    maintenanceMessageHi: s.maintenanceMessageHi ?? '',
    minAppVersion: s.minAppVersion ?? '',
  };
}

export function toRequest(v: SettingsValues): AppSettings {
  const text = (value: string) => value.trim() || null;
  return {
    supportPhone: text(v.supportPhone),
    supportWhatsApp: text(v.supportWhatsApp),
    supportEmail: text(v.supportEmail),
    playStoreUrl: text(v.playStoreUrl),
    websiteUrl: text(v.websiteUrl),
    privacyPolicyUrl: text(v.privacyPolicyUrl),
    termsUrl: text(v.termsUrl),
    maintenanceEnabled: v.maintenanceEnabled,
    maintenanceMessageEn: text(v.maintenanceMessageEn),
    maintenanceMessageHi: text(v.maintenanceMessageHi),
    minAppVersion: text(v.minAppVersion),
  };
}
