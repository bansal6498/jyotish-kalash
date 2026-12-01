import 'i18next';
import type en from '@/i18n/locales/en.json';

// Typed keys: t('auth.sendCode') is checked against en.json at compile time.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof en };
  }
}
