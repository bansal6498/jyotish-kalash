/** Indian mobile number: 10 digits starting 6–9, optionally prefixed with +91, 91 or 0. */
export function normaliseIndianMobile(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** "+919876543210" → "+91 98765 43210" */
export function formatIndianMobile(e164: string): string {
  const match = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return match ? `+91 ${match[1] ?? ''} ${match[2] ?? ''}` : e164;
}

/** "+919876543210" → "9876543210" (for editing in a 10-digit field). */
export function localDigits(e164: string): string {
  return e164.startsWith('+91') ? e164.slice(3) : e164;
}
