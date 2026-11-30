import { asShots, asSize, asTemperature, asVenue, recognizeType } from '@/features/entries/types';
import { supabase } from '@/lib/supabase';

import type { Fav, Recipe } from './favs';

const COLUMNS = 'id, title, coffee_name, coffee_type, milk, size, shots, temperature, venue, cafe_name';

type FavRow = {
  id: string;
  title: string;
  coffee_name: string;
  coffee_type: string | null;
  milk: string | null;
  size: string | null;
  shots: number | null;
  temperature: string | null;
  venue: string | null;
  cafe_name?: string | null;
};

function toFav(row: FavRow): Fav {
  return {
    id: row.id,
    title: row.title,
    name: row.coffee_name,
    type: recognizeType(row.coffee_type),
    milk: row.milk,
    size: asSize(row.size),
    shots: asShots(row.shots),
    temperature: asTemperature(row.temperature),
    venue: asVenue(row.venue),
    cafe: row.cafe_name ?? null,
  };
}

function fieldsFrom(title: string, recipe: Recipe) {
  return {
    title: title.trim(),
    coffee_name: recipe.name.trim(),
    coffee_type: recipe.type,
    milk: recipe.milk,
    size: recipe.size,
    shots: recipe.shots,
    temperature: recipe.temperature,
    venue: recipe.venue,
    cafe_name: recipe.cafe?.trim() || null,
  };
}

// In the order the user put them. Row Level Security limits this to theirs.
export async function fetchFavs(): Promise<Fav[]> {
  const { data, error } = await supabase
    .from('coffee_favs')
    .select(COLUMNS)
    .order('position')
    .order('created_at')
    .returns<FavRow[]>();
  if (error) throw error;
  return data.map(toFav);
}

export async function createFav(title: string, recipe: Recipe, position: number): Promise<Fav> {
  const { data, error } = await supabase
    .from('coffee_favs')
    .insert({ ...fieldsFrom(title, recipe), position })
    .select(COLUMNS)
    .single<FavRow>();
  if (error) throw error;
  return toFav(data);
}

export async function updateFav(id: string, title: string, recipe: Recipe): Promise<Fav> {
  const { data, error } = await supabase
    .from('coffee_favs')
    .update(fieldsFrom(title, recipe))
    .eq('id', id)
    .select(COLUMNS)
    .single<FavRow>();
  if (error) throw error;
  return toFav(data);
}

export async function deleteFav(id: string): Promise<void> {
  const { error } = await supabase.from('coffee_favs').delete().eq('id', id);
  if (error) throw error;
}

// A friend's favs, without the café. Empty when they keep their log to
// themselves.
export async function fetchFriendFavs(friendId: string): Promise<Fav[]> {
  const { data, error } = await supabase.rpc('friend_favs', { friend: friendId });
  if (error) throw error;
  return ((data ?? []) as FavRow[]).map(toFav);
}
