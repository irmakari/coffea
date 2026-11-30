import * as Location from 'expo-location';

import type { Place } from '@/features/entries/types';

type Point = { latitude: number; longitude: number };

// A position the phone found in the last two minutes is still where the
// user is, and comes back at once instead of after a fresh fix.
const RECENT_MS = 2 * 60 * 1000;
const NEARBY_METRES = 150;
// A fix that takes longer than this is given up on, so saving a coffee is
// never held up by a phone that cannot find itself.
const FIX_MS = 6000;

export async function locationAllowed(): Promise<boolean> {
  try {
    return (await Location.getForegroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

// Whether the app has never asked for the location, as on a fresh install.
export async function locationUnasked(): Promise<boolean> {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    return current.status === Location.PermissionStatus.UNDETERMINED;
  } catch {
    return false;
  }
}

// Asks once; afterwards the answer stands until it is changed in Settings.
// Resolves to whether the app may now use the location.
export async function askForLocation(): Promise<boolean> {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await Location.requestForegroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

// The point named the way the phone names its area. A point it cannot name,
// as out at sea or offline, still keeps its pin.
export async function describePlace(point: Point): Promise<Place> {
  const place: Place = { ...point, district: null, city: null, country: null };
  try {
    const [address] = await Location.reverseGeocodeAsync(point);
    if (!address) return place;
    return {
      ...point,
      district: address.district ?? null,
      city: address.city ?? address.subregion ?? null,
      country: address.country ?? null,
    };
  } catch {
    return place;
  }
}

// Where the phone is now, unnamed, or null without permission or a fix.
export async function currentPoint(): Promise<Point | null> {
  try {
    if (!(await locationAllowed())) return null;
    const position =
      (await Location.getLastKnownPositionAsync({ maxAge: RECENT_MS, requiredAccuracy: NEARBY_METRES })) ??
      (await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), FIX_MS)),
      ]));
    if (!position) return null;
    const { latitude, longitude } = position.coords;
    return { latitude, longitude };
  } catch {
    return null;
  }
}

// Where the user is now, or null without permission or a fix.
export async function currentPlace(): Promise<Place | null> {
  const point = await currentPoint();
  return point ? describePlace(point) : null;
}

// The point an address or a place's name leads to, or null when the phone
// knows none.
export async function findPlace(query: string): Promise<Place | null> {
  const text = query.trim();
  if (!text) return null;
  try {
    const [found] = await Location.geocodeAsync(text);
    if (!found) return null;
    return describePlace({ latitude: found.latitude, longitude: found.longitude });
  } catch {
    return null;
  }
}

// "Caferağa, Kadıköy": the label beside a pin. Null for a point the phone
// could not name.
export function placeLabel(place: Place): string | null {
  const parts = [place.district, place.city].filter((part): part is string => !!part?.trim());
  const unique = parts.filter((part, index) => parts.indexOf(part) === index);
  return unique.length > 0 ? unique.join(', ') : (place.country ?? null);
}

// Whether a coffee is fresh enough that where the phone is now is where it
// was had: one logged as "now", or dated within the last hour.
export function isHappeningNow(consumedAt: string | null, now = Date.now()): boolean {
  if (consumedAt === null) return true;
  const at = new Date(consumedAt).getTime();
  return Math.abs(now - at) < 60 * 60 * 1000;
}
