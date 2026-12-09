import { clampDate, fromInputValue, toInputValue } from '@/components/dateInputValue';

describe('web date/time input values', () => {
  const base = new Date(1990, 5, 15, 14, 35, 20);

  it('formats a date and a time for <input>', () => {
    expect(toInputValue('date', base)).toBe('1990-06-15');
    expect(toInputValue('time', base)).toBe('14:35');
    expect(toInputValue('time', new Date(2000, 0, 1, 7, 5))).toBe('07:05');
  });

  it('applies a picked date and keeps the time', () => {
    const picked = fromInputValue('date', '2001-02-03', base);
    expect(picked).toEqual(new Date(2001, 1, 3, 14, 35, 20));
  });

  it('applies a picked time and keeps the day', () => {
    const picked = fromInputValue('time', '06:09', base);
    expect(picked).toEqual(new Date(1990, 5, 15, 6, 9, 0, 0));
    expect(fromInputValue('time', '23:59:30', base)?.getMinutes()).toBe(59);
  });

  it('rejects empty and impossible values', () => {
    expect(fromInputValue('date', '', base)).toBeNull();
    expect(fromInputValue('date', '2023-02-31', base)).toBeNull();
    expect(fromInputValue('time', '24:00', base)).toBeNull();
    expect(fromInputValue('time', 'abc', base)).toBeNull();
  });

  it('round-trips', () => {
    const value = toInputValue('date', base);
    expect(toInputValue('date', fromInputValue('date', value, base) ?? base)).toBe(value);
  });

  it('clamps to the allowed range', () => {
    const min = new Date(1900, 0, 1);
    const max = new Date(2000, 0, 1);
    expect(clampDate(new Date(1800, 0, 1), min, max)).toEqual(min);
    expect(clampDate(new Date(2020, 0, 1), min, max)).toEqual(max);
    expect(clampDate(base, min, max)).toBe(base);
    expect(clampDate(base)).toBe(base);
  });
});
