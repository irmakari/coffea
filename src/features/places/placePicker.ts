import { router } from 'expo-router';

import type { Place } from '@/features/entries/types';

// The place picker is a screen of its own, so the form that opened it waits
// here for the answer. Only one is open at a time.
let pending: { start: Place | null; settle: (place: Place | null) => void } | null = null;

// Opens the picker on `start`, or on where the user is. Resolves to the spot
// chosen, or null when it was closed without one.
export function pickPlace(start: Place | null): Promise<Place | null> {
  pending?.settle(null);
  return new Promise((resolve) => {
    pending = { start, settle: resolve };
    router.push('/place');
  });
}

// What the picker opened on.
export function pickerStart(): Place | null {
  return pending?.start ?? null;
}

// Called once by the picker as it closes, with the spot or with null.
export function settlePlacePick(place: Place | null) {
  const open = pending;
  pending = null;
  open?.settle(place);
}
