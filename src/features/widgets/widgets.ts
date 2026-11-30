import 'expo-sqlite/localStorage/install';

import { requireOptionalNativeModule } from 'expo';
import * as Linking from 'expo-linking';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { useEntries } from '@/features/entries/EntriesProvider';
import type { Entry } from '@/features/entries/types';
import { draftFromFav } from '@/features/favs/favs';
import { useFavs } from '@/features/favs/FavsProvider';
import { currentPlace, isHappeningNow } from '@/features/places/places';
import { useProfile } from '@/features/profile/ProfileProvider';
import { caffeineAt, caffeineLevel } from '@/features/stats/caffeineLevel';
import { computeStreak, weekDays } from '@/features/stats/stats';
import { formatDate, t, weekdayInitials } from '@/i18n';

import type { CaffeineActivityProps, HomeWidgetProps, LockWidgetProps, QueuedLog } from './definitions';

type Definitions = typeof import('./definitions');

// The widgets live in a native extension that only a build made with them
// has. Elsewhere (Android, Expo Go, an older development build) nothing is
// loaded, so the app runs as it did.
let kit: Definitions | null | undefined;
export function widgetKit(): Definitions | null {
  if (kit !== undefined) return kit;
  kit = null;
  if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoWidgets')) return kit;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    kit = require('./definitions') as Definitions;
  } catch {
    kit = null;
  }
  return kit;
}

export function widgetsAvailable() {
  return widgetKit() !== null;
}

// ---------------------------------------------------------------------------
// Whether a coffee starts a caffeine Live Activity on the lock screen. On by
// default, kept on this phone.
// ---------------------------------------------------------------------------

const ACTIVITY_KEY = 'coffea.caffeineActivity';
let activityOn = localStorage.getItem(ACTIVITY_KEY) !== 'off';
const listeners = new Set<() => void>();

export function setCaffeineActivity(on: boolean) {
  activityOn = on;
  localStorage.setItem(ACTIVITY_KEY, on ? 'on' : 'off');
  listeners.forEach((listener) => listener());
  if (!on) endActivities();
}

export function useCaffeineActivitySetting() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => activityOn,
  );
}

function endActivities() {
  for (const instance of widgetKit()?.caffeineActivity.getInstances() ?? []) {
    instance.end('immediate').catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// What the widgets show, from the journal as it is now.
// ---------------------------------------------------------------------------

function isToday(iso: string, now: Date) {
  return new Date(iso).toDateString() === now.toDateString();
}

function homeProps(entries: Entry[], favs: { id: string; title: string }[], now = new Date()): HomeWidgetProps {
  const week = weekDays(entries, now);
  return {
    streak: computeStreak(entries, now).current,
    today: entries.filter((entry) => isToday(entry.consumedAt, now)).length,
    last: entries[0]?.name ?? '',
    week: week.map((day) => day.entry !== null),
    weekLabels: weekdayInitials(),
    todayIndex: week.findIndex((day) => day.today),
    favs: favs.slice(0, 2).map((fav) => ({ id: fav.id, title: fav.title })),
    queued: [],
    toast: '',
    words: {
      today: t('widgets.cupToday'),
      cups: t('widgets.cupsToday'),
      streak: t('widgets.streak'),
      empty: t('widgets.empty'),
      saved: t('widgets.saved'),
      open: t('widgets.addFavs'),
    },
    url: Linking.createURL('/'),
  };
}

const lockWords = () => ({
  mg: t('widgets.mg'),
  today: t('widgets.today'),
  clear: t('widgets.clear'),
  none: t('widgets.noCaffeine'),
});

// The lock screen widget for each of the next twelve hours, so the level
// keeps falling there without the app being opened.
function lockTimeline(entries: Entry[], now = new Date()): { date: Date; props: LockWidgetProps }[] {
  const level = caffeineLevel(entries);
  const clear = level?.clearAt ? formatDate(level.clearAt, 'time') : '';
  const url = Linking.createURL('/stats');
  return Array.from({ length: 13 }, (_, hour) => {
    const date = new Date(now.getTime() + hour * 60 * 60 * 1000);
    const caffeine = caffeineAt(entries, date.getTime());
    return {
      date,
      props: {
        today: entries.filter((entry) => isToday(entry.consumedAt, date)).length,
        caffeine,
        clear: level?.clearAt && level.clearAt > date ? clear : '',
        words: lockWords(),
        url,
      },
    };
  });
}

function activityProps(entries: Entry[], now = new Date()): CaffeineActivityProps | null {
  const level = caffeineLevel(entries);
  if (!level || level.now === 0) return null;
  return {
    caffeine: Math.round(level.now),
    clear: level.clearAt ? formatDate(level.clearAt, 'time') : '',
    coffee: entries[0]?.name ?? '',
    asOf: formatDate(now, 'time'),
    words: {
      caffeine: t('widgets.caffeine'),
      mg: t('widgets.mg'),
      clear: t('widgets.clear'),
      none: t('widgets.lowEnough'),
      asOf: t('widgets.asOf'),
    },
  };
}

// ---------------------------------------------------------------------------
// Coffees tapped on the widget wait in its props until the app logs them.
// ---------------------------------------------------------------------------

const DONE_KEY = 'coffea.widgetQueueDone';

function doneLogs(): Set<string> {
  try {
    const saved = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

function queueKey(item: QueuedLog) {
  return `${item.id}:${item.at}`;
}

// Keeps the widgets and the Live Activity in step with the journal, and logs
// the coffees tapped on the widget. Mounted once, with the signed-in app.
export function useWidgets(signedIn: boolean) {
  const { entries, status, add } = useEntries();
  const { favs, status: favsStatus } = useFavs();
  const { profile } = useProfile();
  const activity = useCaffeineActivitySetting();
  const working = useRef<Promise<void>>(Promise.resolve());
  // The newest coffee seen, so only a new one starts a Live Activity.
  const newest = useRef<string | null>(null);

  // Read through a ref, so the work queued below always sees the latest.
  const latest = useRef({ entries, favs, profile, add, activity });
  useEffect(() => {
    latest.current = { entries, favs, profile, add, activity };
  });

  const ready = signedIn && status === 'ready' && favsStatus !== 'loading';

  useEffect(() => {
    const widgets = widgetKit();
    if (!widgets || !ready) return;

    const sync = () => {
      working.current = working.current.then(async () => {
        const { entries: now, favs: favList, profile: me, add: log, activity: liveOn } = latest.current;

        // Log what was tapped on the widget first, so the update after it
        // does not wipe the queue.
        const timeline = await widgets.homeWidget.getTimeline().catch(() => []);
        const queued = ((timeline.at(-1)?.props as Partial<HomeWidgetProps> | undefined)?.queued ?? []) as QueuedLog[];
        const done = doneLogs();
        let journal = now;
        for (const item of queued) {
          const fav = favList.find((candidate) => candidate.id === item.id);
          if (!fav || done.has(queueKey(item))) continue;
          done.add(queueKey(item));
          localStorage.setItem(DONE_KEY, JSON.stringify([...done].slice(-50)));
          const at = Number.isFinite(item.at) ? new Date(Math.min(item.at, Date.now())) : new Date();
          const consumedAt = at.toISOString();
          // Where the phone is now is where a coffee tapped in the last hour was had.
          const place = isHappeningNow(consumedAt) ? await currentPlace() : null;
          const created = await log({ ...draftFromFav(fav, me.preferredCurrency), consumedAt, place }).catch(
            () => null,
          );
          if (created) journal = [created, ...journal];
        }

        widgets.homeWidget.updateSnapshot(homeProps(journal, favList));
        widgets.lockWidget.updateTimeline(lockTimeline(journal));

        // A coffee just had starts the caffeine on the lock screen; later
        // ones and coming back to the app bring it up to date.
        const instances = widgets.caffeineActivity.getInstances();
        const props = activityProps(journal);
        const fresh = journal[0] && journal[0].id !== newest.current && Date.now() - new Date(journal[0].consumedAt).getTime() < 60 * 60 * 1000;
        const first = newest.current === null;
        newest.current = journal[0]?.id ?? null;
        if (!liveOn || !props) {
          for (const instance of instances) await instance.end('immediate').catch(() => {});
          return;
        }
        if (instances.length > 0) {
          for (const instance of instances) await instance.update(props).catch(() => {});
        } else if (fresh && !first) {
          try {
            widgets.caffeineActivity.start(props, Linking.createURL('/stats'));
          } catch {
            // The user may have turned Live Activities off for the app.
          }
        }
      });
    };

    sync();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    // A fav tapped on the widget while the app is open is logged at once.
    const taps = widgets.addUserInteractionListener((event) => {
      if (event.source === 'CoffeaWidget' && event.target.startsWith('fav:')) sync();
    });
    return () => {
      appState.remove();
      taps.remove();
    };
  }, [ready, entries, favs, activity]);
}
