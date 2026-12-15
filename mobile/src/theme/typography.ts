import { Platform, type TextStyle } from 'react-native';
import type { Language } from '@/i18n';

export type FontWeight = 'regular' | 'medium' | 'bold';

// Fonts are embedded by the expo-font config plugin (app.config.ts); the web loads the same files at
// runtime under the Android names (src/theme/useAppFonts.web.ts). On Android the
// font family name is the file name, so each weight is its own family. On iOS the name comes
// from inside the font file; we use each file's PostScript name, which is unique per weight.
const androidFamilies: Record<Language, Record<FontWeight, string>> = {
  en: {
    regular: 'NotoSans_400Regular',
    medium: 'NotoSans_500Medium',
    bold: 'NotoSans_700Bold',
  },
  hi: {
    regular: 'NotoSansDevanagari_400Regular',
    medium: 'NotoSansDevanagari_500Medium',
    bold: 'NotoSansDevanagari_700Bold',
  },
};

const iosFamilies: Record<Language, Record<FontWeight, string>> = {
  en: {
    regular: 'NotoSans-Regular',
    medium: 'NotoSans-Medium',
    bold: 'NotoSans-Bold',
  },
  hi: {
    regular: 'NotoSansDevanagari-Regular',
    medium: 'NotoSansDevanagari-Medium',
    bold: 'NotoSansDevanagari-Bold',
  },
};

const families = Platform.OS === 'ios' ? iosFamilies : androidFamilies;

export function fontFamily(language: Language, weight: FontWeight): string {
  return families[language][weight];
}

/** Display serif (Tiro Devanagari Hindi) for headings; it covers both Latin and Devanagari. */
export const serifFamily =
  Platform.OS === 'ios' ? 'TiroDevaHindi-Regular' : 'TiroDevanagariHindi_400Regular';

export type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';

// Devanagari needs taller line heights than Latin for matras above and below the line.
export const textVariants: Record<TextVariant, { size: number; weight: FontWeight }> = {
  display: { size: 28, weight: 'bold' },
  title: { size: 22, weight: 'bold' },
  heading: { size: 18, weight: 'medium' },
  body: { size: 16, weight: 'regular' },
  label: { size: 14, weight: 'medium' },
  caption: { size: 13, weight: 'regular' },
};

export function textStyle(language: Language, variant: TextVariant): TextStyle {
  const { size, weight } = textVariants[variant];
  return {
    fontFamily: fontFamily(language, weight),
    fontSize: size,
    lineHeight: Math.round(size * (language === 'hi' ? 1.6 : 1.4)),
  };
}

/** Upper bound for system font scaling so layouts stay usable at the largest settings. */
export const maxFontSizeMultiplier = 2;
