/**
 * Moon shape for a tithi. Tithi n (1–30) covers Moon–Sun elongation (n−1)·12° … n·12°, so the
 * middle of the tithi is (n − 0.5)·12°. Illuminated fraction k = (1 − cos e) / 2.
 * Shukla paksha (1–15) is waxing: lit on the right, as seen from India; Krishna (16–30) on the left.
 */
export function moonIllumination(tithi: number): { fraction: number; waxing: boolean } {
  const n = Math.min(Math.max(Math.round(tithi), 1), 30);
  const elongation = ((n - 0.5) * 12 * Math.PI) / 180;
  return { fraction: (1 - Math.cos(elongation)) / 2, waxing: n <= 15 };
}

/**
 * SVG path of the lit part of a moon disc of radius r centred at (cx, cy): the lit half-disc edge,
 * then back along the terminator (a half-ellipse with x-radius r·|1 − 2k|).
 */
export function moonLitPath(tithi: number, cx: number, cy: number, r: number): string {
  const { fraction, waxing } = moonIllumination(tithi);
  const rx = r * Math.abs(1 - 2 * fraction);
  const crescent = fraction < 0.5;
  const top = `${cx} ${cy - r}`;
  const bottom = `${cx} ${cy + r}`;
  // y grows downward, so sweep-flag 1 is clockwise on screen.
  const limbSweep = waxing ? 1 : 0; // top → right → bottom (waxing) or top → left → bottom
  // Back to the top: a crescent's terminator bulges toward the lit side, a gibbous one away from it.
  const terminatorSweep = waxing === crescent ? 0 : 1;
  return `M${top} A${r} ${r} 0 0 ${limbSweep} ${bottom} A${rx.toFixed(2)} ${r} 0 0 ${terminatorSweep} ${top}Z`;
}
