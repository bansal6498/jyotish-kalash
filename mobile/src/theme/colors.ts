// Brand palette: night-sky navy and gold from the logo, on warm ivory (see docs/design/DESIGN_SYSTEM.md).
// The general tokens (primary, background, text, …) map onto it so every shared component follows
// the Home design. app.config.ts repeats the navy for the splash screen and adaptive icon.
export const colors = {
  primary: '#10152B', // navy: filled buttons, selected chips/tabs, links and icons on ivory
  primaryPressed: '#25265E',
  primarySoft: '#F3EDE0', // pale gold panel (highlighted rows, info cards)
  secondary: '#7A5A22', // deep gold text on ivory (AA)
  accent: '#D6AE68', // gold
  background: '#F8F6F0', // ivory
  surface: '#FFFFFF',
  surfaceMuted: '#F3EFE6',
  text: '#10152B',
  textMuted: '#5E5B78',
  textOnPrimary: '#F8F6F0',
  border: '#E6E0D2',
  borderStrong: '#CFC6B2',
  switchOff: '#A39A85', // off-state switch track, about 2.8:1 on white
  error: '#B3261E',
  errorSoft: '#FCE8E6',
  success: '#2E7D32',
  successSoft: '#E6F4EA',
  warning: '#8A5A00',
  warningSoft: '#FFF4D6',
  overlay: 'rgba(16, 21, 43, 0.5)',

  // Night-sky palette from the logo (navy + gold), used by the Home screen and the tab bar.
  night: '#10152B', // deepest navy, hero and dark cards
  nightRaised: '#25265E', // indigo, raised surfaces on navy
  nightBar: '#181C3A', // tab bar
  violet: '#6854A5',
  gold: '#D6AE68',
  goldPressed: '#C49A52', // gold button while pressed
  goldDeep: '#7A5A22', // gold text on light backgrounds (AA on ivory)
  goldWash: '#F3EDE0', // pale gold panel
  ivory: '#F8F6F0', // page background under the hero; text on navy
  lavender: '#C9C6E3', // secondary text on navy
  lavenderMuted: '#B9B6D6', // tertiary text / inactive icons on navy
  ink: '#10152B', // primary text on ivory
  inkMuted: '#5E5B78', // secondary text on ivory
  hairline: '#ECE6D8', // card borders on ivory

  // Inner pages (Kundli section)
  navy: '#181B3C', // curved inner-page header, dark cards
  indigo: '#2B2A6B', // hero card gradient start (to navy)
  goldText: '#8A6A2F', // sign numbers, small gold text on light cards
  antiqueGold: '#B08A4A', // chart lines
  saffron: '#C4661F', // ascendant marker on light backgrounds
  saffronBright: '#F2A649', // flame accent on navy
  goldSoftText: '#E3C690', // soft gold text on navy
  cardBorder: '#ECE5D6',
  rowDivider: '#F0EADF',
  rowStripe: '#FBF9F4',
  slate: '#4F4C6A', // shadow planets, muted icons
  textPast: '#6B6880', // elapsed periods
} as const;

/** Background / text pairs for status tags. */
export const statusTones = {
  exalted: { bg: '#E3F3EC', fg: '#1F6B4F' },
  own: { bg: '#F3EAD6', fg: '#7A5A22' },
  friendly: { bg: '#EEEAF8', fg: '#5B47A0' },
  enemy: { bg: '#FBE8E3', fg: '#A2432F' },
  shadow: { bg: '#ECEBF2', fg: '#4F4C6A' },
  doshaPresent: { bg: '#FBE8E3', fg: '#A2432F' },
  noDosha: { bg: '#E3F3EC', fg: '#1F6B4F' },
} as const;

export type StatusTone = keyof typeof statusTones;

export type ColorName = keyof typeof colors;
