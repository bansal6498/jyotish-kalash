import type { AppConfig } from '@/features/app-config/api';
import { compareVersions, gateFor, isUpdateRequired } from '@/features/app-config/gate';

const config = (overrides: Partial<AppConfig> = {}): AppConfig => ({
  support: { phone: null, email: null, whatsApp: null },
  links: { playStore: 'https://play.example/app', website: null, privacyPolicy: null, terms: null },
  maintenance: { enabled: false, messageEn: null, messageHi: null },
  minAppVersion: null,
  ...overrides,
});

describe('compareVersions', () => {
  it.each([
    ['1.2.10', '1.2.9', 1],
    ['1.2.9', '1.2.10', -1],
    ['1.0', '1.0.0', 0],
    ['0.1.0', '0.2.0', -1],
    ['2.0.0-beta.1', '2.0.0', 0],
  ])('%s vs %s → %d', (a, b, expected) => {
    expect(compareVersions(a, b)).toBe(expected);
  });
});

describe('isUpdateRequired', () => {
  it('asks for an update only when this build is older than the minimum', () => {
    expect(isUpdateRequired('0.1.0', '0.2.0')).toBe(true);
    expect(isUpdateRequired('0.2.0', '0.2.0')).toBe(false);
    expect(isUpdateRequired('1.0.0', null)).toBe(false);
    expect(isUpdateRequired('1.0.0', ' ')).toBe(false);
  });
});

describe('gateFor', () => {
  it('lets the app run without config (offline first start) or when nothing is set', () => {
    expect(gateFor(undefined, 'en', 'android', '0.1.0')).toBeNull();
    expect(gateFor(config(), 'en', 'android', '0.1.0')).toBeNull();
  });

  it('forces an update on old native builds, with the Play Store link on Android', () => {
    const c = config({ minAppVersion: '0.2.0' });
    expect(gateFor(c, 'en', 'android', '0.1.0')).toEqual({
      kind: 'update',
      storeUrl: 'https://play.example/app',
    });
    expect(gateFor(c, 'en', 'ios', '0.1.0')).toEqual({ kind: 'update', storeUrl: null });
    // The web app is always the latest build.
    expect(gateFor(c, 'en', 'web', '0.1.0')).toBeNull();
  });

  it('shows the maintenance message in the app language, falling back to the other one', () => {
    const c = config({
      maintenance: { enabled: true, messageEn: 'Back at 6', messageHi: 'छह बजे' },
    });
    expect(gateFor(c, 'hi', 'android', '1.0.0')).toEqual({ kind: 'maintenance', message: 'छह बजे' });
    expect(gateFor(c, 'en', 'android', '1.0.0')).toEqual({
      kind: 'maintenance',
      message: 'Back at 6',
    });
    const enOnly = config({
      maintenance: { enabled: true, messageEn: 'Back at 6', messageHi: null },
    });
    expect(gateFor(enOnly, 'hi', 'web', '1.0.0')).toEqual({
      kind: 'maintenance',
      message: 'Back at 6',
    });
  });

  it('puts a required update ahead of maintenance', () => {
    const c = config({
      minAppVersion: '9.0.0',
      maintenance: { enabled: true, messageEn: null, messageHi: null },
    });
    expect(gateFor(c, 'en', 'android', '1.0.0')?.kind).toBe('update');
  });
});
