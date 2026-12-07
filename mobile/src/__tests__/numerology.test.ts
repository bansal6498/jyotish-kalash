import {
  formatSteps,
  numerologyFor,
  parseBirthDate,
  relationsFor,
} from '@/features/astrology/numerology';

describe('numerology', () => {
  it('works the examples: 28/11/1998 → Mulank 1, Bhagyank 3', () => {
    const n = numerologyFor('1998-11-28');
    expect(n?.mulank.value).toBe(1);
    expect(formatSteps(n!.mulank)).toBe('2 + 8 = 10 → 1 + 0 = 1');
    expect(n?.bhagyank.value).toBe(3);
    expect(formatSteps(n!.bhagyank)).toBe(
      '2 + 8 + 1 + 1 + 1 + 9 + 9 + 8 = 39 → 3 + 9 = 12 → 1 + 2 = 3',
    );
  });

  it('keeps a single-digit day as it is', () => {
    const n = numerologyFor('2000-01-07');
    expect(n?.mulank.value).toBe(7);
    expect(formatSteps(n!.mulank)).toBe('7');
    expect(n?.bhagyank.value).toBe(1); // 0+7+0+1+2+0+0+0 = 10 → 1
  });

  it('reduces 11, 22 and 33 like any other number (no master numbers)', () => {
    expect(numerologyFor('1990-01-11')?.mulank.value).toBe(2);
    expect(numerologyFor('1990-01-22')?.mulank.value).toBe(4);
    expect(numerologyFor('1993-09-29')?.bhagyank.value).toBe(6); // 42 → 6
    expect(numerologyFor('1989-12-18')?.bhagyank.value).toBe(3); // 39 → 12 → 3
    expect(numerologyFor('2000-01-08')?.bhagyank.value).toBe(2); // 8 + 1 + 2 = 11 → 2
    expect(numerologyFor('2009-09-02')?.bhagyank.value).toBe(4); // 2 + 9 + 2 + 9 = 22 → 4
  });

  it('leaves zeros out of a long sum', () => {
    expect(formatSteps(numerologyFor('2000-01-05')!.bhagyank)).toBe('5 + 1 + 2 = 8');
  });

  it('ignores a time part after the date', () => {
    expect(numerologyFor('1998-11-28T05:20:00')?.bhagyank.value).toBe(3);
  });

  it.each([
    undefined,
    null,
    '',
    'abc',
    '28/11/1998',
    '1998-13-01',
    '1998-02-30',
    '2001-02-29',
    '1998-00-10',
  ])('returns nothing for a missing or invalid date (%p)', (value) => {
    expect(numerologyFor(value)).toBeUndefined();
  });

  it('accepts 29 Feb in a leap year', () => {
    expect(parseBirthDate('2000-02-29')).toEqual({ day: 29, month: 2, year: 2000 });
  });
});

describe('Mulank relations', () => {
  it('picks the row for the Mulank', () => {
    expect(relationsFor(1)).toEqual({ friendly: [2, 3, 9], enemy: [8], neutral: [4, 5, 6, 7] });
    expect(relationsFor(2)?.enemy).toEqual([]);
    expect(relationsFor(8)?.neutral).toEqual([]);
    expect(relationsFor(numerologyFor('1990-01-22')?.mulank.value)?.enemy).toEqual([2, 9]);
  });

  it('is undefined without a Mulank', () => {
    expect(relationsFor(undefined)).toBeUndefined();
  });
});
