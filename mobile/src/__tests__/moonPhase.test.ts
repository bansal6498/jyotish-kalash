import { moonIllumination, moonLitPath } from '@/features/home/moonPhase';

describe('moonIllumination', () => {
  it('is nearly full on Purnima and nearly dark on Amavasya', () => {
    expect(moonIllumination(15).fraction).toBeGreaterThan(0.99);
    expect(moonIllumination(30).fraction).toBeLessThan(0.01);
  });

  it('is half lit around Ashtami in both pakshas', () => {
    expect(moonIllumination(8).fraction).toBeCloseTo(0.5, 5);
    expect(moonIllumination(23).fraction).toBeCloseTo(0.5, 5);
  });

  it('waxes in Shukla paksha and wanes in Krishna paksha', () => {
    expect(moonIllumination(1).waxing).toBe(true);
    expect(moonIllumination(15).waxing).toBe(true);
    expect(moonIllumination(16).waxing).toBe(false);
    expect(moonIllumination(26).waxing).toBe(false);
    expect(moonIllumination(3).fraction).toBeLessThan(moonIllumination(10).fraction);
    expect(moonIllumination(20).fraction).toBeGreaterThan(moonIllumination(27).fraction);
  });
});

describe('moonLitPath', () => {
  it('draws the lit limb on the right while waxing and on the left while waning', () => {
    // second arc command: "A r r 0 0 <sweep> bottom"
    expect(moonLitPath(5, 27, 27, 22)).toContain('A22 22 0 0 1 27 49');
    expect(moonLitPath(20, 27, 27, 22)).toContain('A22 22 0 0 0 27 49');
  });

  it('bends the terminator toward the lit side for a crescent and away for a gibbous moon', () => {
    expect(moonLitPath(3, 27, 27, 22)).toMatch(/0 0 0 27 5Z$/); // waxing crescent
    expect(moonLitPath(12, 27, 27, 22)).toMatch(/0 0 1 27 5Z$/); // waxing gibbous
    expect(moonLitPath(18, 27, 27, 22)).toMatch(/0 0 0 27 5Z$/); // waning gibbous
    expect(moonLitPath(27, 27, 27, 22)).toMatch(/0 0 1 27 5Z$/); // waning crescent
  });
});
