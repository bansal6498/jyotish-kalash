import { useKundli } from '@/features/astrology/api';
import type { ZodiacSign } from '@/features/astrology/types';
import { useBirthProfiles } from '@/features/birth-profiles/api';

/** The user's Moon sign, from the Kundli of their primary birth profile (undefined until known). */
export function useMoonSign(): ZodiacSign | undefined {
  const profiles = useBirthProfiles();
  const primary = profiles.data?.find((p) => p.isPrimary);
  return useKundli(primary?.id).data?.chart.moonSign;
}
