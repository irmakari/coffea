import {
  emptyDraft,
  isCoffeeType,
  isMilkType,
  recognizeType,
  takesMilk,
  takesShots,
  takesSize,
  type Entry,
  type EntryDraft,
  type Shots,
  type Size,
  type Temperature,
  type Venue,
} from '@/features/entries/types';
import { formatNumber, t } from '@/i18n';

// A coffee ordered again and again, kept under a name of its own: what it
// is and how it is served, ready to fill the log in from.
export type Fav = {
  id: string;
  title: string;
  name: string;
  // One of `coffeeTypes`, or the user's own wording.
  type: string | null;
  milk: string | null;
  size: Size | null;
  shots: Shots | null;
  temperature: Temperature | null;
  venue: Venue | null;
  // Never shared with friends.
  cafe: string | null;
};

// What makes a fav, without its name: the recipe.
export type Recipe = Omit<Fav, 'id' | 'title'>;

export const MAX_FAVS = 12;

// The coffee as the form edits it, from a fav.
export function draftFromFav(fav: Recipe, currency: string): EntryDraft {
  const predefined = isCoffeeType(fav.type) ? fav.type : null;
  return {
    ...emptyDraft(currency),
    name: fav.name,
    type: predefined ?? (fav.type ? 'other' : null),
    customType: predefined ? '' : (fav.type ?? ''),
    milk: isMilkType(fav.milk) ? fav.milk : null,
    cafe: fav.cafe ?? '',
    size: fav.size,
    shots: fav.shots,
    temperature: fav.temperature,
    venue: fav.venue,
  };
}

// A fav's recipe, from a draft as the form has it, keeping only what still
// applies to the type, the way saving a coffee does.
export function recipeFromDraft(draft: EntryDraft, name: string): Recipe {
  const custom = draft.customType.trim();
  return {
    name,
    type: draft.type === 'other' ? (recognizeType(custom || null) ?? 'other') : draft.type,
    milk: takesMilk(draft.type) ? draft.milk : null,
    size: takesSize(draft.type) ? draft.size : null,
    shots: takesShots(draft.type) ? draft.shots : null,
    temperature: draft.temperature,
    venue: draft.venue,
    cafe: draft.cafe.trim() || null,
  };
}

export function recipeFromEntry(entry: Entry): Recipe {
  return {
    name: entry.name,
    type: entry.type,
    milk: entry.milk,
    size: entry.size,
    shots: entry.shots,
    temperature: entry.temperature,
    venue: entry.venue,
    cafe: entry.cafe,
  };
}

// "Medium · 2 shots · Lactose-free · Iced": how it is served, in the order
// it would be ordered.
export function recipeLine(recipe: Pick<Recipe, 'size' | 'shots' | 'milk' | 'temperature'>): string {
  const parts: string[] = [];
  if (recipe.size) parts.push(t(`entry.size.${recipe.size}`));
  if (recipe.shots) {
    parts.push(recipe.shots === 1 ? t('entry.shots.one') : t('entry.shots.other', { count: formatNumber(recipe.shots) }));
  }
  if (isMilkType(recipe.milk)) parts.push(t(`milkTypes.${recipe.milk}`));
  if (recipe.temperature === 'iced') parts.push(t('entry.temperature.iced'));
  return parts.join(' · ');
}

// Two coffees are the same order when what they are and how they are served
// agree. The name and café may differ.
export function recipeKey(recipe: Pick<Recipe, 'type' | 'milk' | 'size' | 'shots' | 'temperature'>): string {
  return [recipe.type?.trim().toLowerCase() ?? '', recipe.milk ?? '', recipe.size ?? '', recipe.shots ?? '', recipe.temperature ?? ''].join('|');
}

// How far apart two times of day are, in hours, round the clock.
function hoursApart(a: Date, b: Date) {
  const minutes = Math.abs(a.getHours() * 60 + a.getMinutes() - (b.getHours() * 60 + b.getMinutes()));
  return Math.min(minutes, 24 * 60 - minutes) / 60;
}

// The favs in the order the log shows them: the one usually had around this
// time of day first, then the one had most often, then as the user put them.
// The morning flat white leads at nine; the afternoon iced latte at four.
export function favsForNow(favs: Fav[], entries: Entry[], now = new Date()): Fav[] {
  const byKey = new Map(favs.map((fav) => [recipeKey(fav), { aroundNow: 0, ever: 0 }]));
  for (const entry of entries.slice(0, 300)) {
    const score = byKey.get(recipeKey(entry));
    if (!score) continue;
    score.ever += 1;
    if (hoursApart(new Date(entry.consumedAt), now) <= 2) score.aroundNow += 1;
  }
  return favs
    .map((fav, index) => ({ fav, index, score: byKey.get(recipeKey(fav))! }))
    .sort((a, b) => b.score.aroundNow - a.score.aroundNow || b.score.ever - a.score.ever || a.index - b.index)
    .map(({ fav }) => fav);
}

// How many times a coffee is had the same way before the app offers to keep
// it as a fav.
const SUGGEST_AFTER = 3;
// Only the last few weeks count, so an old habit is not offered.
const SUGGEST_WINDOW = 30;

// A coffee the user keeps having the same way and has not made a fav of:
// offered once it has been had three times in the last thirty coffees, and
// only where it says more than its type alone.
export function suggestedFav(favs: Fav[], entries: Entry[], dismissed: Set<string>): { recipe: Recipe; count: number } | null {
  const kept = new Set(favs.map(recipeKey));
  const counts = new Map<string, { entry: Entry; count: number }>();
  for (const entry of entries.slice(0, SUGGEST_WINDOW)) {
    if (!entry.type) continue;
    const detailed = entry.milk || entry.size || entry.shots || entry.temperature;
    if (!detailed) continue;
    const key = recipeKey(entry);
    if (kept.has(key) || dismissed.has(key)) continue;
    const seen = counts.get(key);
    // The newest of them stands for the rest, with its name and café.
    if (seen) seen.count += 1;
    else counts.set(key, { entry, count: 1 });
  }
  let best: { entry: Entry; count: number } | null = null;
  for (const candidate of counts.values()) {
    if (candidate.count >= SUGGEST_AFTER && (!best || candidate.count > best.count)) best = candidate;
  }
  return best ? { recipe: recipeFromEntry(best.entry), count: best.count } : null;
}

// "Irmak's Fav", from the name the user goes by; "My Fav" without one.
export function defaultFavTitle(displayName: string | null | undefined, taken: string[]): string {
  const first = displayName?.trim().split(/\s+/)[0];
  const base = first ? t('favs.defaultTitle', { name: first }) : t('favs.defaultTitleMine');
  if (!taken.includes(base)) return base;
  for (let number = 2; ; number++) {
    const next = `${base} ${number}`;
    if (!taken.includes(next)) return next;
  }
}
