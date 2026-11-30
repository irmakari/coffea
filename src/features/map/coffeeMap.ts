import { createPhotoLinks } from '@/features/entries/photoStorage';
import type { Entry, Place } from '@/features/entries/types';
import { loggedFromEntry, type Face, type LoggedCoffee } from '@/features/friends/friendsLogApi';
import { supabase } from '@/lib/supabase';

// One coffee on the map: as the friends log has it, with where it was had.
export type MapCoffee = LoggedCoffee & {
  cafe: string | null;
  place: Place;
};

// The coffees had at one spot, newest first.
export type Spot = {
  key: string;
  latitude: number;
  longitude: number;
  coffees: MapCoffee[];
};

export type MapFilter = 'all' | 'mine' | 'friends';

type Row = {
  id: string;
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_path: string | null;
  coffee_name: string;
  coffee_type: string | null;
  cafe_name: string | null;
  sticker_path: string | null;
  consumed_at: string;
  latitude: number;
  longitude: number;
  place_district: string | null;
  place_city: string | null;
  place_country: string | null;
  // How it was served, rated and noted. Missing until the server sends them.
  milk?: string | null;
  size?: string | null;
  shots?: number | null;
  temperature?: string | null;
  venue?: string | null;
  rating?: number | null;
  notes?: string | null;
};

// Friends' coffees that they put on the map.
export async function fetchFriendsMap(): Promise<MapCoffee[]> {
  const { data, error } = await supabase.rpc('friends_map', { page_size: 300 });
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const paths = [
    ...new Set(rows.flatMap((row) => [row.avatar_path, row.sticker_path].filter((path) => path !== null))),
  ];
  const links = await createPhotoLinks(paths).catch(() => new Map<string, string>());
  return rows.map((row) => ({
    id: row.id,
    person: {
      id: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarPath: row.avatar_path,
      avatarUrl: (row.avatar_path && links.get(row.avatar_path)) || null,
    },
    name: row.coffee_name,
    type: row.coffee_type,
    milk: row.milk ?? null,
    size: row.size ?? null,
    shots: row.shots ?? null,
    temperature: row.temperature ?? null,
    venue: row.venue ?? null,
    rating: row.rating ?? null,
    notes: row.notes?.trim() || null,
    consumedAt: row.consumed_at,
    albumNumber: null,
    stickerPath: row.sticker_path,
    stickerUrl: (row.sticker_path && links.get(row.sticker_path)) || null,
    photo: null,
    cafe: row.cafe_name,
    place: {
      latitude: row.latitude,
      longitude: row.longitude,
      district: row.place_district,
      city: row.place_city,
      country: row.place_country,
    },
  }));
}

// The user's own pinned coffees, all of them, whether friends see them or not.
export function ownMap(entries: Entry[], me: Face): MapCoffee[] {
  return entries.flatMap((entry) =>
    entry.place ? [{ ...loggedFromEntry(entry, me), cafe: entry.cafe, place: entry.place }] : [],
  );
}

// About 20 metres: coffees closer than that are the same café.
const GRID = 5000;

// Coffees gathered by the spot they were had at, newest spot first.
export function gatherSpots(coffees: MapCoffee[]): Spot[] {
  const spots = new Map<string, Spot>();
  const newestFirst = [...coffees].sort((a, b) => b.consumedAt.localeCompare(a.consumedAt));
  for (const coffee of newestFirst) {
    const key = `${Math.round(coffee.place.latitude * GRID)}:${Math.round(coffee.place.longitude * GRID)}`;
    const spot = spots.get(key);
    if (spot) spot.coffees.push(coffee);
    else spots.set(key, { key, latitude: coffee.place.latitude, longitude: coffee.place.longitude, coffees: [coffee] });
  }
  return [...spots.values()];
}

export function filterCoffees(coffees: MapCoffee[], filter: MapFilter, me: string | undefined): MapCoffee[] {
  if (filter === 'mine') return coffees.filter((coffee) => coffee.person.id === me);
  if (filter === 'friends') return coffees.filter((coffee) => coffee.person.id !== me);
  return coffees;
}

// Neighbourhoods, cities and countries the user has had a coffee in. A
// neighbourhood's name is only unique within its city, so it is counted with it.
export function passport(entries: Entry[]) {
  const districts = new Set<string>();
  const cities = new Map<string, string>();
  const countries = new Set<string>();
  for (const entry of entries) {
    const place = entry.place;
    if (!place) continue;
    if (place.country) countries.add(place.country);
    if (place.city) cities.set(place.city.toLowerCase(), place.city);
    if (place.district) districts.add(`${place.city ?? ''}:${place.district}`.toLowerCase());
  }
  return {
    districts: districts.size,
    cities: [...cities.values()],
    countries: [...countries],
  };
}
