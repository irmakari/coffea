import { isCoffeeType, isMilkType, type Entry } from '@/features/entries/types';
import { formatDate, formatNumber, t } from '@/i18n';

import { computeStats, type StatsPeriod } from './stats';

// What a period covers: from its first moment up to, not including, `end`.
export type Range = { start: Date; end: Date };

// The week (from Monday) or month `offset` periods back from the one `now`
// is in: 0 is this one, 1 the one before. A period still running ends now.
export function periodRange(period: 'week' | 'month', offset: number, now = new Date()): Range {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'week') {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - offset * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { start, end: end > now ? now : end };
  }
  start.setDate(1);
  start.setMonth(start.getMonth() - offset);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  return { start, end: end > now ? now : end };
}

export function entriesIn(entries: Entry[], range: Range): Entry[] {
  return entries.filter((entry) => {
    const at = new Date(entry.consumedAt);
    return at >= range.start && at < range.end;
  });
}

// The stretch of the period before this one, cut to the same length so far:
// the first ten days of this month are set against the first ten of the
// last, not all of it. Null for all time, which has nothing before it.
export function previousRange(period: StatsPeriod, now = new Date()): Range | null {
  if (period === 'all') return null;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  if (period === 'month') start.setDate(1);
  if (period === 'year') start.setMonth(0, 1);
  const before = new Date(start);
  if (period === 'week') before.setDate(before.getDate() - 7);
  if (period === 'month') before.setMonth(before.getMonth() - 1);
  if (period === 'year') before.setFullYear(before.getFullYear() - 1);
  return { start: before, end: new Date(before.getTime() + (now.getTime() - start.getTime())) };
}

// ---------------------------------------------------------------------------
// The shape of a period: how the cups fall across it.
// ---------------------------------------------------------------------------

export type Bar = { key: string; label: string; detail: string; count: number; current: boolean };

// The cups of a period, a bar per day of a week or month, per month of a year,
// and per month of the last twelve for all time. Bars still to come are there,
// empty, so the axis always spans the period.
export function rhythm(entries: Entry[], period: StatsPeriod, now = new Date()): Bar[] {
  const counts = new Map<string, number>();
  const daily = period === 'week' || period === 'month';
  for (const entry of entries) {
    const at = new Date(entry.consumedAt);
    const key = daily ? `${at.getFullYear()}-${at.getMonth()}-${at.getDate()}` : `${at.getFullYear()}-${at.getMonth()}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const bars: Bar[] = [];
  if (daily) {
    const first = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (period === 'week') first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
    else first.setDate(1);
    const length = period === 'week' ? 7 : new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (let index = 0; index < length; index++) {
      const day = new Date(first);
      day.setDate(first.getDate() + index);
      const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`;
      bars.push({
        key,
        label: period === 'week' ? formatDate(day, 'weekdayInitial') : String(day.getDate()),
        detail: formatDate(day, 'dayShort'),
        count: counts.get(key) ?? 0,
        current: day.toDateString() === now.toDateString(),
      });
    }
    return bars;
  }

  const first = period === 'year' ? new Date(now.getFullYear(), 0, 1) : new Date(now.getFullYear(), now.getMonth() - 11, 1);
  for (let index = 0; index < 12; index++) {
    const month = new Date(first.getFullYear(), first.getMonth() + index, 1);
    const key = `${month.getFullYear()}-${month.getMonth()}`;
    bars.push({
      key,
      label: formatDate(month, 'monthNarrow'),
      detail: formatDate(month, 'month'),
      count: counts.get(key) ?? 0,
      current: month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth(),
    });
  }
  return bars;
}

// Cups per hour of the day, midnight first.
export function byHour(entries: Entry[]): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const entry of entries) hours[new Date(entry.consumedAt).getHours()] += 1;
  return hours;
}

// Cups per day of the week, Monday first.
export function byWeekday(entries: Entry[]): number[] {
  const days = Array.from({ length: 7 }, () => 0);
  for (const entry of entries) days[(new Date(entry.consumedAt).getDay() + 6) % 7] += 1;
  return days;
}

// The time of day coffee is usually had, averaged round the clock so that
// 23:00 and 01:00 make midnight, not noon. In minutes after midnight.
export function usualMinute(entries: Entry[]): number | null {
  if (entries.length === 0) return null;
  let x = 0;
  let y = 0;
  for (const entry of entries) {
    const at = new Date(entry.consumedAt);
    const angle = ((at.getHours() * 60 + at.getMinutes()) / 1440) * 2 * Math.PI;
    x += Math.cos(angle);
    y += Math.sin(angle);
  }
  let angle = Math.atan2(y, x);
  if (angle < 0) angle += 2 * Math.PI;
  // Rounded to the quarter hour: "10:30", not "10:27".
  return Math.round(((angle / (2 * Math.PI)) * 1440) / 15) * 15 % 1440;
}

export function clockTime(minute: number) {
  const at = new Date();
  at.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return formatDate(at, 'time');
}

// ---------------------------------------------------------------------------
// A coffee personality: one name for how someone drinks their coffee.
// ---------------------------------------------------------------------------

export const personalities = [
  'icedSoul',
  'purist',
  'earlyBird',
  'nightOwl',
  'cafeHopper',
  'explorer',
  'loyal',
  'oatGang',
  'steady',
] as const;
export type Personality = (typeof personalities)[number];

const plantMilks = new Set(['oat', 'almond', 'soy', 'coconut']);

// The first that fits, from the most telling down. Needs a handful of coffees
// to say anything; with fewer, everyone is steady.
export function personalityOf(entries: Entry[]): Personality {
  const total = entries.length;
  if (total < 5) return 'steady';
  const share = (count: number) => count / total;
  const iced = entries.filter((entry) => entry.temperature === 'iced' || entry.type === 'icedLatte' || entry.type === 'coldBrew').length;
  const short = entries.filter((entry) => entry.type === 'espresso' || entry.type === 'turkish').length;
  const plant = entries.filter((entry) => isMilkType(entry.milk) && plantMilks.has(entry.milk)).length;
  const hours = entries.map((entry) => new Date(entry.consumedAt).getHours());
  const early = hours.filter((hour) => hour < 9).length;
  const late = hours.filter((hour) => hour >= 17).length;
  const stats = computeStats(entries);
  const atCafes = entries.filter((entry) => entry.cafe).length;

  if (share(iced) >= 0.5) return 'icedSoul';
  if (share(short) >= 0.4) return 'purist';
  if (share(plant) >= 0.5) return 'oatGang';
  if (share(early) >= 0.4) return 'earlyBird';
  if (share(late) >= 0.3) return 'nightOwl';
  if (stats.distinctCafes >= 5 && atCafes / total >= 0.5) return 'cafeHopper';
  if (stats.distinctTypes >= 6) return 'explorer';
  if (stats.topType && share(stats.topType.count) >= 0.6) return 'loyal';
  return 'steady';
}

// ---------------------------------------------------------------------------
// A few plain sentences about the period, the most telling first.
// ---------------------------------------------------------------------------

function typeLabel(type: string) {
  return isCoffeeType(type) ? t(`coffeeTypes.${type}`) : type;
}

export function insightsFor(all: Entry[], inPeriod: Entry[], period: StatsPeriod, now = new Date()): string[] {
  const lines: string[] = [];
  if (inPeriod.length === 0) return lines;

  // Against the same stretch of the period before.
  const before = previousRange(period, now);
  if (before) {
    const earlier = entriesIn(all, before).length;
    if (earlier > 0) {
      const change = Math.round(((inPeriod.length - earlier) / earlier) * 100);
      if (change >= 10) lines.push(t(`stats.insights.more.${period}`, { percent: formatNumber(change) }));
      else if (change <= -10) lines.push(t(`stats.insights.fewer.${period}`, { percent: formatNumber(-change) }));
      else lines.push(t(`stats.insights.same.${period}`));
    }
  }

  // Coffees had for the first time ever in this period.
  const start = inPeriod.at(-1)?.consumedAt;
  if (start) {
    const seenBefore = new Set(
      all.filter((entry) => entry.consumedAt < start && entry.type).map((entry) => entry.type!.toLowerCase()),
    );
    const firsts = new Set(
      inPeriod.filter((entry) => entry.type && !seenBefore.has(entry.type.toLowerCase())).map((entry) => typeLabel(entry.type!)),
    );
    if (firsts.size === 1) lines.push(t('stats.insights.firstType', { name: [...firsts][0] }));
    else if (firsts.size > 1) lines.push(t('stats.insights.firstTypes', { count: formatNumber(firsts.size) }));

    const cafesBefore = new Set(
      all.filter((entry) => entry.consumedAt < start && entry.cafe).map((entry) => entry.cafe!.trim().toLowerCase()),
    );
    const newCafes = new Set(
      inPeriod.filter((entry) => entry.cafe && !cafesBefore.has(entry.cafe.trim().toLowerCase())).map((entry) => entry.cafe!.trim().toLowerCase()),
    );
    if (newCafes.size > 0) {
      lines.push(
        newCafes.size === 1 ? t('stats.insights.newCafe') : t('stats.insights.newCafes', { count: formatNumber(newCafes.size) }),
      );
    }
  }

  // The busiest day of the week, once there are enough days to say.
  if (period !== 'week' && inPeriod.length >= 8) {
    const days = byWeekday(inPeriod);
    const top = days.indexOf(Math.max(...days));
    const monday = new Date(2024, 0, 1);
    monday.setDate(monday.getDate() + top);
    lines.push(t('stats.insights.busiestDay', { day: formatDate(monday, 'weekday') }));
  }

  return lines.slice(0, 4);
}
