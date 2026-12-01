import {
  formatIndianMobile,
  localDigits,
  normaliseIndianMobile,
} from '@/features/auth/phoneNumber';

describe('normaliseIndianMobile', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['919876543210', '+919876543210'],
    ['09876543210', '+919876543210'],
    ['6000000000', '+916000000000'],
  ])('%s → %s', (input, expected) => {
    expect(normaliseIndianMobile(input)).toBe(expected);
  });

  it.each(['', '12345', '5876543210', '98765432101', '+1 9876543210'])('rejects %s', (input) => {
    expect(normaliseIndianMobile(input)).toBeNull();
  });

  it('formats and strips the country code', () => {
    expect(formatIndianMobile('+919876543210')).toBe('+91 98765 43210');
    expect(localDigits('+919876543210')).toBe('9876543210');
  });
});
