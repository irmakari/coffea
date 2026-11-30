import { isCoffeeType, type Entry } from '@/features/entries/types';
import { caffeineOf } from '@/features/stats/caffeine';
import { entriesIn, periodRange, personalityOf, usualMinute, type Personality, type Range } from '@/features/stats/insights';
import { computeStats } from '@/features/stats/stats';

export type ReceiptPeriod = 'week' | 'month';

// One line of the receipt: a coffee, how many, and their caffeine.
export type ReceiptLine = { key: string; name: string; drink: string | null; qty: number; mg: number };

export type Receipt = {
  period: ReceiptPeriod;
  range: Range;
  // How many coffees the journal held by the end of the period: the order number.
  order: number;
  lines: ReceiptLine[];
  // Lines left off a long receipt, folded into one.
  more: number;
  count: number;
  caffeine: number;
  // The currency most paid in, and what was paid in it.
  spent: { currency: string; total: number } | null;
  topCafe: string | null;
  // Minutes after midnight.
  hour: number | null;
  days: number;
  daysInPeriod: number;
  personality: Personality;
  // Up to four coffees with photos, the most-had kinds first, for stickers.
  stickers: Entry[];
  // Drinks to draw where there are not enough stickers.
  drinks: string[];
};

const MAX_LINES = 8;

function lineName(entry: Entry) {
  return entry.type && isCoffeeType(entry.type) && entry.type !== 'other' ? entry.type : (entry.type ?? entry.name);
}

export function buildReceipt(entries: Entry[], period: ReceiptPeriod, offset: number, now = new Date()): Receipt {
  const range = periodRange(period, offset, now);
  const inPeriod = entriesIn(entries, range);
  const stats = computeStats(inPeriod);

  const grouped = new Map<string, ReceiptLine>();
  for (const entry of inPeriod) {
    const name = lineName(entry);
    const key = name.trim().toLowerCase();
    const line = grouped.get(key) ?? { key, name, drink: entry.type ?? entry.name, qty: 0, mg: 0 };
    line.qty += 1;
    line.mg += caffeineOf(entry);
    grouped.set(key, line);
  }
  const sorted = [...grouped.values()].sort((a, b) => b.qty - a.qty || b.mg - a.mg);

  const withPhotos = new Map<string, Entry>();
  for (const line of sorted) {
    const photo = inPeriod.find((entry) => entry.photoUrl && lineName(entry).trim().toLowerCase() === line.key);
    if (photo) withPhotos.set(line.key, photo);
  }

  const fullLength =
    period === 'week'
      ? 7
      : new Date(range.start.getFullYear(), range.start.getMonth() + 1, 0).getDate();

  return {
    period,
    range,
    order: entries.filter((entry) => new Date(entry.consumedAt) < range.end).length,
    lines: sorted.slice(0, MAX_LINES),
    more: Math.max(0, sorted.length - MAX_LINES),
    count: inPeriod.length,
    caffeine: inPeriod.reduce((sum, entry) => sum + caffeineOf(entry), 0),
    spent: stats.spending[0] ? { currency: stats.spending[0].currency, total: stats.spending[0].total } : null,
    topCafe: stats.topCafe?.label ?? null,
    hour: usualMinute(inPeriod),
    days: stats.activeDays,
    daysInPeriod: fullLength,
    personality: personalityOf(inPeriod),
    stickers: [...withPhotos.values()].slice(0, 4),
    drinks: sorted.map((line) => line.drink ?? line.name).slice(0, 4),
  };
}

// A barcode that is the user's own: bar widths from their name and the
// period, so the same receipt always prints the same code.
export function barcodeBars(seed: string, count = 54): number[] {
  let hash = 2166136261;
  for (const char of seed) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let index = 0; index < count; index++) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    bars.push(1 + (Math.abs(hash) % 3));
  }
  return bars;
}
