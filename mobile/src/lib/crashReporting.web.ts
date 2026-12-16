// Crashlytics has no web SDK. The web build reports nothing; same exports as crashReporting.ts.
export function startCrashReporting(): Promise<void> {
  return Promise.resolve();
}

export function setCrashReportingUser(_userId: string | null): Promise<void> {
  return Promise.resolve();
}

export function reportError(_error: unknown, _context: string): Promise<void> {
  return Promise.resolve();
}
