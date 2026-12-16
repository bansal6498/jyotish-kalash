import type { AppConfig } from '@/features/app-config/api';

/** Compares dotted version numbers ("1.2.10" > "1.2.9"). Missing parts count as 0; text after a "-" is ignored. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) =>
    v
      .split('-')[0]!
      .split('.')
      .map((p) => Number.parseInt(p, 10) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

/** True when this build is older than the minimum the owner set in /app-config. */
export function isUpdateRequired(appVersion: string, minAppVersion: string | null): boolean {
  return (
    minAppVersion !== null &&
    minAppVersion.trim() !== '' &&
    compareVersions(appVersion, minAppVersion) < 0
  );
}

const PLAY_STORE_FALLBACK = 'https://play.google.com/store/apps/details?id=com.jyotishkalash.app';

export type Gate =
  { kind: 'update'; storeUrl: string | null } | { kind: 'maintenance'; message: string | null };

/** What, if anything, must block the app: a forced update first, then maintenance. */
export function gateFor(
  config: AppConfig | undefined,
  language: string,
  platform: string,
  version: string,
): Gate | null {
  if (!config) return null;
  // The web app is always the latest build, so only native builds are asked to update.
  if (platform !== 'web' && isUpdateRequired(version, config.minAppVersion)) {
    const storeUrl =
      platform === 'android' ? (config.links.playStore ?? PLAY_STORE_FALLBACK) : null;
    return { kind: 'update', storeUrl };
  }
  if (config.maintenance.enabled) {
    const { messageEn, messageHi } = config.maintenance;
    return {
      kind: 'maintenance',
      message: (language === 'hi' ? messageHi : messageEn) ?? messageEn ?? messageHi,
    };
  }
  return null;
}
