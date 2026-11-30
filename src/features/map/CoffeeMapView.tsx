import { AppleMaps, type CameraPosition } from 'expo-maps';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { Chip, Icon, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useEntries } from '@/features/entries/EntriesProvider';
import { CoffeesSheet, useReactions } from '@/features/friends/FriendsLogList';
import { useFriends } from '@/features/friends/FriendsProvider';
import { currentPoint, placeLabel } from '@/features/places/places';
import { useProfile } from '@/features/profile/ProfileProvider';
import { formatNumber, t } from '@/i18n';
import { tapFeedback } from '@/lib/haptics';
import { colors, radii, spacing, themed } from '@/theme';

import {
  fetchFriendsMap,
  filterCoffees,
  gatherSpots,
  ownMap,
  type MapCoffee,
  type MapFilter,
  type Spot,
} from './coffeeMap';
import { madePin, pinJob } from './pinImage';
import { PinStudio } from './PinStudio';
import { useMapLook } from './mapLook';

const CITY_ZOOM = 12;
// Where the map opens with no coffee on it and no fix on the phone.
const WORLD: CameraPosition = { coordinates: { latitude: 30, longitude: 15 }, zoom: 1 };
const filters: MapFilter[] = ['all', 'mine', 'friends'];

type Status = 'loading' | 'ready' | 'error';

// The user's pinned coffees and the ones friends put on the map.
function useMapCoffees() {
  const { session } = useAuth();
  const { profile } = useProfile();
  const { entries, status: entriesStatus } = useEntries();
  const { friends, status: friendsStatus } = useFriends();
  const [friendCoffees, setFriendCoffees] = useState<MapCoffee[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  // Whether the friends' coffees last fetched were for a user with friends,
  // so a fetch made before the friends came in does not count as done.
  const [fetchedFor, setFetchedFor] = useState<boolean | null>(null);
  const generation = useRef(0);
  const hasFriends = friends.length > 0;
  const me = session?.user.id;

  const reload = useCallback(async () => {
    const mine = ++generation.current;
    if (!hasFriends) {
      setFriendCoffees([]);
      setStatus('ready');
      setFetchedFor(false);
      return;
    }
    try {
      const latest = await fetchFriendsMap();
      if (mine !== generation.current) return;
      setFriendCoffees(latest);
      setStatus('ready');
    } catch {
      if (mine !== generation.current) return;
      setStatus('error');
    }
    setFetchedFor(true);
  }, [hasFriends]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const own = useMemo(
    () =>
      me
        ? ownMap(entries, {
            id: me,
            username: profile.username,
            displayName: profile.displayName,
            avatarPath: profile.avatarPath,
            avatarUrl: profile.avatarUrl,
          })
        : [],
    [entries, me, profile.username, profile.displayName, profile.avatarPath, profile.avatarUrl],
  );
  // Everything the map opens on is in: the user's coffees, their friends and
  // the coffees those friends pinned.
  const settled = entriesStatus !== 'loading' && friendsStatus !== 'loading' && fetchedFor === hasFriends;
  return { me, own, friendCoffees, status, settled };
}

function spotTitle(spot: Spot) {
  const cafe = spot.coffees.find((coffee) => coffee.cafe)?.cafe;
  return cafe ?? placeLabel(spot.coffees[0].place) ?? t('place.unnamed');
}

// The coffee map. `leading` sits at the start of the row of filters over the
// map, and `top` is how far down that row starts, clear of the status bar.
export function CoffeeMapView({ leading, top = 0 }: { leading?: ReactNode; top?: number }) {
  const { me, own, friendCoffees, status, settled } = useMapCoffees();
  const look = useMapLook({ isMyLocationEnabled: true, selectionEnabled: false });
  const [filter, setFilter] = useState<MapFilter>('all');
  const [openSpot, setOpenSpot] = useState<string | null>(null);
  // Counts pins made, so the map picks each one up as it comes.
  const [, setPinsMade] = useState(0);
  const notePinMade = useCallback(() => setPinsMade((count) => count + 1), []);

  const coffees = useMemo(
    () => filterCoffees([...own, ...friendCoffees], filter, me),
    [own, friendCoffees, filter, me],
  );
  const spots = useMemo(() => gatherSpots(coffees), [coffees]);
  const jobs = useMemo(() => new Map(spots.map((spot) => [spot.key, pinJob(spot)])), [spots]);

  const shown = spots.find((spot) => spot.key === openSpot) ?? null;
  const { reactions, toggleReaction } = useReactions(shown?.coffees ?? []);

  // Opens on the newest coffee, the user's own when there is one, so the map
  // starts where they have been lately; with none, where the phone is. Set
  // once, after everything is in: a camera that changes later moves the map
  // under the user's fingers.
  const [camera, setCamera] = useState<CameraPosition | null>(null);
  const first = own[0] ?? friendCoffees[0] ?? null;
  if (!camera && settled && first) {
    setCamera({
      coordinates: { latitude: first.place.latitude, longitude: first.place.longitude },
      zoom: CITY_ZOOM,
    });
  }
  const lookAround = !camera && settled && !first;
  useEffect(() => {
    if (!lookAround) return;
    let current = true;
    currentPoint().then((here) => {
      if (current) setCamera(here ? { coordinates: here, zoom: CITY_ZOOM } : WORLD);
    });
    return () => {
      current = false;
    };
  }, [lookAround]);

  if (Platform.OS !== 'ios') {
    return (
      <View style={styles.message}>
        <Icon name="map" size={32} color="textMuted" />
        <Text variant="small" color="textSecondary" align="center">
          {t('coffeeMap.unavailable')}
        </Text>
      </View>
    );
  }

  const annotations: AppleMaps.Annotation[] = [];
  const markers: AppleMaps.Marker[] = [];
  for (const spot of spots) {
    const coordinates = { latitude: spot.latitude, longitude: spot.longitude };
    const job = jobs.get(spot.key);
    const icon = job ? madePin(job.key) : null;
    if (icon) {
      annotations.push({ id: spot.key, coordinates, icon, title: spotTitle(spot), text: '' });
    } else {
      // Until its picture is made.
      const mine = spot.coffees.every((coffee) => coffee.person.id === me);
      markers.push({
        id: spot.key,
        coordinates,
        title: spotTitle(spot),
        systemImage: 'cup.and.saucer.fill',
        tintColor: mine ? colors.accent : colors.textSecondary,
      });
    }
  }

  const open = (id: string | undefined) => {
    if (!id) return;
    tapFeedback();
    setOpenSpot(id);
  };

  const count = shown?.coffees.length ?? 0;
  const where = shown ? placeLabel(shown.coffees[0].place) : null;
  const title = shown ? spotTitle(shown) : '';

  return (
    <View style={styles.root}>
      {/* Drawn first, so the map covers it. */}
      <PinStudio jobs={[...jobs.values()]} onMade={notePinMade} />
      <View style={styles.frame}>
        {/* Mounted only once it knows where to open. */}
        {camera ? (
          <AppleMaps.View
            style={styles.map}
            cameraPosition={camera}
            annotations={annotations}
            markers={markers}
            uiSettings={{ compassEnabled: false, togglePitchEnabled: false, myLocationButtonEnabled: true }}
            {...look}
            onAnnotationClick={(annotation) => open(annotation.id)}
            onMarkerClick={(marker) => open(marker.id)}
          />
        ) : null}
        <View style={[styles.filters, { top: top + spacing.md }]} pointerEvents="box-none">
          {leading}
          {filters.map((option) => (
            <View key={option} style={styles.filter}>
              <Chip label={t(`coffeeMap.${option}`)} selected={filter === option} onPress={() => setFilter(option)} />
            </View>
          ))}
        </View>
        {status === 'ready' && spots.length === 0 ? (
          <View style={styles.hint} pointerEvents="none">
            <Text variant="small" color="textSecondary" align="center">
              {t('coffeeMap.empty')}
            </Text>
          </View>
        ) : status === 'error' ? (
          <View style={styles.hint} pointerEvents="none">
            <Text variant="small" color="textSecondary" align="center">
              {t('coffeeMap.error')}
            </Text>
          </View>
        ) : null}
      </View>

      <CoffeesSheet
        visible={shown !== null}
        coffees={shown?.coffees ?? []}
        me={me}
        reactions={reactions}
        onReact={toggleReaction}
        showWho
        onClose={() => setOpenSpot(null)}
        head={
          <View style={styles.sheetHead}>
            <Text variant="title" numberOfLines={1}>
              {title}
            </Text>
            <Text variant="small" color="textSecondary" numberOfLines={1}>
              {[
                count === 1 ? t('coffeeMap.here.one') : t('coffeeMap.here.other', { count: formatNumber(count) }),
                where && where !== title ? where : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = themed(() => ({
  root: {
    flex: 1,
  },
  frame: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  map: {
    flex: 1,
  },
  filters: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  // Unpicked chips are bare words; over a map they need a card under them.
  filter: {
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  hint: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.xxl,
    padding: spacing.md,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
  },
  message: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xxl,
  },
  sheetHead: {
    flex: 1,
    gap: spacing.xs,
  },
}));
