import { appConfigSchema, whatsAppUrl } from '@/features/app-config/api';

jest.mock('@/lib/env', () => ({
  env: { apiUrl: 'http://api.test', appEnv: 'development', firebaseConfigured: false },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: () => Promise.resolve(null),
  setItemAsync: () => Promise.resolve(),
  deleteItemAsync: () => Promise.resolve(),
}));

describe('app config', () => {
  it('parses the /app-config response', () => {
    const config = appConfigSchema.parse({
      support: { phone: '+919876543210', email: 'support@example.com', whatsApp: null },
      links: {
        playStore: null,
        website: null,
        privacyPolicy: 'https://example.com/privacy',
        terms: null,
      },
      maintenance: { enabled: false, messageEn: null, messageHi: null },
      minAppVersion: '1.0.0',
    });

    expect(config.support.phone).toBe('+919876543210');
    expect(config.links.privacyPolicy).toBe('https://example.com/privacy');
  });

  it('rejects a response without support details', () => {
    expect(appConfigSchema.safeParse({ minAppVersion: null }).success).toBe(false);
  });

  it('builds a WhatsApp link from an E.164 number', () => {
    expect(whatsAppUrl('+919876543210')).toBe('https://wa.me/919876543210');
  });
});
