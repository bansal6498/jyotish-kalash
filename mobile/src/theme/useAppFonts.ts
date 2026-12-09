/**
 * Native: the fonts are embedded at build time by the expo-font config plugin (app.config.ts), so
 * they are always ready. The web loads them at runtime; see useAppFonts.web.ts.
 */
export function useAppFonts(): boolean {
  return true;
}
