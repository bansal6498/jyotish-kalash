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

  // Night-sky palette from the logo (navy + gold), used by the Home screen and the tab bar.
  night: '#10152B', // deepest navy, hero and dark cards
  nightRaised: '#25265E', // indigo, raised surfaces on navy
  nightBar: '#181C3A', // tab bar
  violet: '#6854A5',
  gold: '#D6AE68',
  goldDeep: '#7A5A22', // gold text on light backgrounds (AA on ivory)
  goldWash: '#F3EDE0', // pale gold panel
  ivory: '#F8F6F0', // page background under the hero; text on navy
  lavender: '#C9C6E3', // secondary text on navy
  lavenderMuted: '#B9B6D6', // tertiary text / inactive icons on navy
  ink: '#10152B', // primary text on ivory
  inkMuted: '#5E5B78', // secondary text on ivory
  hairline: '#ECE6D8', // card borders on ivory
} as const;

export type ColorName = keyof typeof colors;
