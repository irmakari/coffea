import 'expo-sqlite/localStorage/install';

import { useMemo, useSyncExternalStore } from 'react';

import { useEntries } from './EntriesProvider';
import { coffeeTypes, isCoffeeType } from './types';

// How many drinks fan out over the tab bar's cup when it is held.
export const ARC_DRINKS = 7;

// The drinks the user picked for the arc, in the order they fan out. Empty
// leaves it to the journal: the drinks most logged, then the usual ones.
// A matter of habit on this phone, so kept on the device.
const KEY = 'coffea.arcDrinks';

function read(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((drink): drink is string => typeof drink === 'string').slice(0, ARC_DRINKS) : [];
  } catch {
    return [];
  }
}

let chosen = read();
const listeners = new Set<() => void>();

export function setArcDrinks(drinks: string[]) {
  chosen = drinks.slice(0, ARC_DRINKS);
  if (chosen.length === 0) {
    localStorage.removeItem(KEY);
  } else {
    localStorage.setItem(KEY, JSON.stringify(chosen));
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// The drinks picked by hand, or empty while the journal decides.
export function useChosenArcDrinks(): string[] {
  return useSyncExternalStore(subscribe, () => chosen);
}

// The drinks most logged, then the usual ones.
function automatic(types: (string | null)[]) {
  const counts = new Map<string, number>();
  for (const type of types) {
    if (type && type !== 'other') counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([type]) => type);
  const usual = coffeeTypes.filter((type) => type !== 'other' && !ranked.includes(type));
  return [...ranked, ...usual].slice(0, ARC_DRINKS);
}

// The drinks for the arc over the cup: the ones picked, else the journal's.
export function useArcDrinks(): string[] {
  const { entries } = useEntries();
  const picked = useChosenArcDrinks();
  return useMemo(
    () => (picked.length > 0 ? picked : automatic(entries.map((entry) => entry.type))),
    [picked, entries],
  );
}

// Every drink that can go on the arc: the predefined types, then the user's
// own coffees from the journal, the most logged first.
export function useArcOptions(): string[] {
  const { entries } = useEntries();
  return useMemo(() => {
    const own = new Map<string, number>();
    for (const entry of entries) {
      const type = entry.type?.trim();
      if (!type || isCoffeeType(type)) continue;
      own.set(type, (own.get(type) ?? 0) + 1);
    }
    const extras = [...own.entries()].sort((a, b) => b[1] - a[1]).map(([type]) => type);
    return [...coffeeTypes.filter((type) => type !== 'other'), ...extras];
  }, [entries]);
}
