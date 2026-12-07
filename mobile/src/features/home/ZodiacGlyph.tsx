import Svg, { Path } from 'react-native-svg';
import type { ZodiacSign } from '@/features/astrology/types';

// The 12 rashi symbols as single-stroke line icons on a 24×24 grid.
const GLYPHS: Record<ZodiacSign, string> = {
  aries:
    'M12 21V10M12 10C12 5.5 10 3 7 3S3 5 3 7.5 4.5 11 7 10.5M12 10c0-4.5 2-7 5-7s4 2 4 4.5-1.5 4-4 3.5',
  taurus: 'M12 10.5a5 5 0 1 0 .01 0M4 3.5c1 3.5 4 6 8 6s7-2.5 8-6',
  gemini: 'M5 4c4.5 1.5 9.5 1.5 14 0M5 20c4.5-1.5 9.5-1.5 14 0M9 5.2v13.6M15 5.2v13.6',
  cancer:
    'M7 7.2C11 4.5 16.5 5 20 8.5M17 16.8C13 19.5 7.5 19 4 15.5M9.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M19.5 14.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  leo: 'M7.5 19.5a3 3 0 1 1 3-3V8.5a4.5 4.5 0 0 1 9 0c0 4.5-4 6-4 9.5a2 2 0 0 0 4 .5',
  virgo:
    'M3 5.5c1.3 0 2 .8 2 2V18M5 9c0-2 1.3-3 3-3s3 1 3 3v9M11 9c0-2 1.3-3 3-3s3 1 3 3v5.5c0 2.5 1.5 4 4 3.5M17 13c1.5-1.5 4-1 4 1.5S18.5 19 15 21',
  libra: 'M3 20h18M3 16h5.5a3.5 3.5 0 1 1 7 0H21',
  scorpio:
    'M3 5.5c1.3 0 2 .8 2 2V18M5 9c0-2 1.3-3 3-3s3 1 3 3v9M11 9c0-2 1.3-3 3-3s3 1 3 3v8c0 1.3.7 2 2 2h2.5M19 16.5l2.5 2.5-2.5 2.5',
  sagittarius: 'M4 20 20 4M12 4h8v8M7 11.5l5.5 5.5',
  capricorn:
    'M3 5c2 0 3 1.8 3 4v10M6 9c0-2.8 1.8-4 3.8-4S13 6.8 13 9.5V17c0 2 1.5 3 3.3 3a3 3 0 0 0 0-6c-1.8 0-3.3 1.3-3.3 3',
  aquarius: 'M3 10.5l3-3 3 3 3-3 3 3 3-3 3 3M3 17l3-3 3 3 3-3 3 3 3-3 3 3',
  pisces: 'M5.5 3c4 4.5 4 13.5 0 18M18.5 3c-4 4.5-4 13.5 0 18M4 12h16',
};

/** Line icon of a zodiac sign (decorative; label it on the parent). */
export function ZodiacGlyph({
  sign,
  color,
  size = 26,
}: {
  sign: ZodiacSign;
  color: string;
  size?: number;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d={GLYPHS[sign]} />
    </Svg>
  );
}
