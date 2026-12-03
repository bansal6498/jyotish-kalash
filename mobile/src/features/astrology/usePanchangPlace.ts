import type { PanchangPlace } from '@/features/astrology/api';
import { useBirthProfiles } from '@/features/birth-profiles/api';
import { usePanchangPlace } from '@/stores/panchangPlace';

/** The city chosen for the Panchang, else the primary birth profile's place. */
export function useEffectivePanchangPlace(): {
  place: PanchangPlace | null;
  chosen: boolean;
  setPlace: (place: PanchangPlace | null) => void;
} {
  const { place, setPlace } = usePanchangPlace();
  const profiles = useBirthProfiles();
  if (place) return { place, chosen: true, setPlace };
  const primary = profiles.data?.find((p) => p.isPrimary);
  const fallback = primary
    ? {
        placeName: primary.placeName,
        latitude: primary.latitude,
        longitude: primary.longitude,
        timeZoneId: primary.timeZoneId,
      }
    : null;
  return { place: fallback, chosen: false, setPlace };
}
