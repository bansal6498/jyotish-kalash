import { Text, type TextProps } from 'react-native';
import { useLanguage } from '@/components/useLanguage';
import { colors, maxFontSizeMultiplier, textStyle, type ColorName, type FontWeight } from '@/theme';
import { fontFamily, type TextVariant } from '@/theme/typography';

interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: ColorName;
  weight?: FontWeight;
  align?: 'left' | 'center' | 'right';
  /** Font size outside the variant scale; line height follows the language. */
  size?: number;
}

/** All visible text goes through this so the font follows the app language (Latin/Devanagari). */
export function AppText({
  variant = 'body',
  color = 'text',
  weight,
  align,
  size,
  style,
  ...rest
}: AppTextProps) {
  const language = useLanguage();
  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        textStyle(language, variant),
        weight && { fontFamily: fontFamily(language, weight) },
        { color: colors[color] },
        align && { textAlign: align },
        size !== undefined && {
          fontSize: size,
          lineHeight: Math.round(size * (language === 'hi' ? 1.6 : 1.4)),
        },
        style,
      ]}
      {...rest}
    />
  );
}
