import { requireOptionalNativeModule } from 'expo-modules-core';
import { apiRequest } from '@/lib/api';
import { placeSchema } from '@/features/places/api';
import { z } from 'zod';

export interface DevicePlace {
  placeName: string;
  latitude: number;
  longitude: number;
  timeZoneId: string;
}

export async function getDeviceLocation(): Promise<DevicePlace | null> {
  if (!requireOptionalNativeModule('ExpoLocation')) return null;

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Location = require('expo-location') as typeof import('expo-location');

  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') return null;

  const loc = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Low,
  });

  const [geocode] = await Location.reverseGeocodeAsync({
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
  });

  const cityName = geocode?.city ?? geocode?.subregion ?? geocode?.region;
  if (!cityName) return null;

  // Search our places API to get a proper place with timeZoneId
  try {
    const results = await apiRequest(
      `/places/search?q=${encodeURIComponent(cityName)}&limit=5`,
      z.array(placeSchema),
      { auth: 'optional' },
    );
    if (results.length === 0) return null;

    // Pick the closest result to the device coordinates
    const best = results.reduce((a, b) => {
      const distA =
        Math.abs(a.latitude - loc.coords.latitude) + Math.abs(a.longitude - loc.coords.longitude);
      const distB =
        Math.abs(b.latitude - loc.coords.latitude) + Math.abs(b.longitude - loc.coords.longitude);
      return distA <= distB ? a : b;
    });

    return {
      placeName: best.displayName,
      latitude: best.latitude,
      longitude: best.longitude,
      timeZoneId: best.timeZoneId,
    };
  } catch {
    return null;
  }
}
