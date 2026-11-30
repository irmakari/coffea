import 'expo-sqlite/localStorage/install';

import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';

import { recipeKey, type Fav, type Recipe } from './favs';
import { createFav, deleteFav, fetchFavs, updateFav } from './favsApi';

type FavsState = {
  // In the order the user put them.
  favs: Fav[];
  status: 'loading' | 'ready' | 'error';
  add: (title: string, recipe: Recipe) => Promise<Fav>;
  update: (id: string, title: string, recipe: Recipe) => Promise<void>;
  remove: (id: string) => Promise<void>;
  // Coffees the user said no to keeping as a fav, so they are not offered again.
  dismissed: Set<string>;
  dismiss: (recipe: Recipe) => void;
};

const FavsContext = createContext<FavsState | null>(null);

// Offers turned down, on this phone.
const DISMISSED_KEY = 'coffea.favs.dismissed';

function readDismissed(): Set<string> {
  try {
    const saved = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]');
    return new Set(Array.isArray(saved) ? saved.filter((key): key is string => typeof key === 'string') : []);
  } catch {
    return new Set();
  }
}

export function FavsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;

  // Keyed by user, so signing out or switching accounts starts from empty.
  return (
    <FavsStore key={userId ?? 'signed-out'} userId={userId}>
      {children}
    </FavsStore>
  );
}

function FavsStore({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [favs, setFavs] = useState<Fav[]>([]);
  const [status, setStatus] = useState<FavsState['status']>('loading');
  const [dismissed, setDismissed] = useState(readDismissed);

  const reload = useCallback(async () => {
    try {
      setFavs(await fetchFavs());
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    fetchFavs().then(
      (loaded) => {
        if (cancelled) return;
        setFavs(loaded);
        setStatus('ready');
      },
      () => {
        if (!cancelled) setStatus('error');
      },
    );
    // Coming back to the app picks up favs changed on another device.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') reload();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [userId, reload]);

  const value = useMemo<FavsState>(
    () => ({
      favs,
      status,
      add: async (title, recipe) => {
        const created = await createFav(title, recipe, favs.length);
        setFavs((current) => [...current, created]);
        return created;
      },
      update: async (id, title, recipe) => {
        const updated = await updateFav(id, title, recipe);
        setFavs((current) => current.map((fav) => (fav.id === id ? updated : fav)));
      },
      remove: async (id) => {
        await deleteFav(id);
        setFavs((current) => current.filter((fav) => fav.id !== id));
      },
      dismissed,
      dismiss: (recipe) => {
        const next = new Set(dismissed).add(recipeKey(recipe));
        setDismissed(next);
        localStorage.setItem(DISMISSED_KEY, JSON.stringify([...next]));
      },
    }),
    [favs, status, dismissed],
  );

  return <FavsContext value={value}>{children}</FavsContext>;
}

export function useFavs() {
  const context = use(FavsContext);
  if (!context) throw new Error('useFavs must be used inside FavsProvider');
  return context;
}
