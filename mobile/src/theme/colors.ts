// Placeholder brand palette (owner to supply final brand colours). app.config.ts repeats
// saffron and cream for the splash screen and adaptive icon, and
// scripts/generate-brand-assets.py uses saffron, maroon, gold and cream to colour the logo.
export const colors = {
  primary: '#A64B0A', // deep saffron; white text on it passes WCAG AA
  primaryPressed: '#843B07',
  primarySoft: '#FBE7D3',
  secondary: '#7A1F2B', // maroon
  accent: '#E8B030', // gold
  background: '#FFF8EF', // cream
  surface: '#FFFFFF',
  surfaceMuted: '#F6EDE2',
  text: '#2B1B17',
  textMuted: '#6B5B55',
  textOnPrimary: '#FFFFFF',
  border: '#E6D6C3',
  borderStrong: '#C9B29A',
  error: '#B3261E',
  errorSoft: '#FCE8E6',
  success: '#2E7D32',
  successSoft: '#E6F4EA',
  warning: '#8A5A00',
  warningSoft: '#FFF4D6',
  overlay: 'rgba(43, 27, 23, 0.45)',
} as const;

export type ColorName = keyof typeof colors;
