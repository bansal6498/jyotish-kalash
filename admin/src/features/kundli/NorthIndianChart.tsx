import { useTranslation } from 'react-i18next';
import { housesFrom, type Planet, type ZodiacSign } from '@/features/kundli/types';

// 400×400 North Indian chart: fixed houses (1 at the top centre, counter-clockwise), signs rotate.
const HOUSE_CENTRES: readonly (readonly [number, number])[] = [
  [200, 100],
  [100, 33],
  [33, 100],
  [100, 200],
  [33, 300],
  [100, 367],
  [200, 300],
  [300, 367],
  [367, 300],
  [300, 200],
  [367, 100],
  [300, 33],
];
const SIGN_NUMBER_POSITIONS: readonly (readonly [number, number])[] = [
  [200, 182],
  [100, 82],
  [82, 104],
  [182, 204],
  [80, 304],
  [100, 322],
  [200, 222],
  [300, 322],
  [320, 304],
  [218, 204],
  [320, 104],
  [300, 82],
];
// Corner triangles (2, 3, 5, 6, 8, 9, 11, 12) are smaller than the diamonds.
const SMALL_HOUSES = new Set([2, 3, 5, 6, 8, 9, 11, 12]);

export function NorthIndianChart({
  lagna,
  placements,
  retrograde,
  label,
}: {
  lagna: ZodiacSign;
  placements: { planet: Planet; sign: ZodiacSign }[];
  retrograde: ReadonlySet<Planet>;
  label: string;
}) {
  const { t } = useTranslation();
  const houses = housesFrom(lagna, placements);

  return (
    <svg
      viewBox="0 0 400 400"
      role="img"
      aria-label={label}
      className="aspect-square w-full max-w-md text-foreground"
    >
      <title>{label}</title>
      <g fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={1.5}>
        <rect x={1} y={1} width={398} height={398} />
        <line x1={1} y1={1} x2={399} y2={399} />
        <line x1={399} y1={1} x2={1} y2={399} />
        <polygon points="200,1 399,200 200,399 1,200" />
      </g>
      {houses.map((house, index) => {
        const [cx, cy] = HOUSE_CENTRES[index] ?? [0, 0];
        const [sx, sy] = SIGN_NUMBER_POSITIONS[index] ?? [0, 0];
        const lines: { key: string; text: string; retro: boolean }[] = house.planets.map((p) => ({
          key: p,
          text: t(`astro.planetShort.${p}`),
          retro: retrograde.has(p),
        }));
        if (house.house === 1)
          lines.unshift({ key: 'asc', text: t('astro.ascendantShort'), retro: false });
        const lineHeight = SMALL_HOUSES.has(house.house) ? 15 : 18;
        const fontSize = SMALL_HOUSES.has(house.house) ? 13 : 15;
        // Two columns when a corner house gets crowded.
        const columns = SMALL_HOUSES.has(house.house) && lines.length > 3 ? 2 : 1;
        const rows = Math.ceil(lines.length / columns);
        const top = cy - ((rows - 1) * lineHeight) / 2;
        return (
          <g key={house.house}>
            <text
              x={sx}
              y={sy}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={12}
              fill="currentColor"
              fillOpacity={0.55}
            >
              {house.signNumber}
            </text>
            {lines.map((line, i) => {
              const column = columns === 2 ? (i % 2 === 0 ? -16 : 16) : 0;
              const row = columns === 2 ? Math.floor(i / 2) : i;
              return (
                <text
                  key={line.key}
                  x={cx + column}
                  y={top + row * lineHeight}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={fontSize}
                  fontWeight={house.house === 1 && i === 0 ? 600 : 500}
                  fill="currentColor"
                >
                  {line.text}
                  {line.retro && (
                    <tspan fontSize={fontSize * 0.7} dy={-fontSize * 0.35}>
                      {t('astro.retrogradeShort')}
                    </tspan>
                  )}
                </text>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
