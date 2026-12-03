import { useTranslation } from 'react-i18next';
import { Image, type ImageStyle, type StyleProp } from 'react-native';

// Generated from assets/brand/logo-primary.webp by scripts/generate-brand-assets.py.
const SOURCES = {
  full: { image: require('../../assets/logo.png'), aspectRatio: 697 / 900 }, // emblem + wordmark
  mark: { image: require('../../assets/logo-mark.png'), aspectRatio: 1 }, // emblem only
} as const;

interface BrandLogoProps {
  variant?: keyof typeof SOURCES;
  /** Rendered height in dp; width follows the logo's aspect ratio. */
  height: number;
  style?: StyleProp<ImageStyle>;
}

/** The primary Jyotish Kalash logo, in the app's brand colours, for light backgrounds. */
export function BrandLogo({ variant = 'mark', height, style }: BrandLogoProps) {
  const { t } = useTranslation();
  const { image, aspectRatio } = SOURCES[variant];
  return (
    <Image
      source={image}
      style={[{ height, width: height * aspectRatio }, style]}
      resizeMode="contain"
      accessibilityRole="image"
      accessibilityLabel={t('common.appName')}
      accessibilityIgnoresInvertColors
    />
  );
}
