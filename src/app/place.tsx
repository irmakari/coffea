import { AppleMaps, type CameraPosition } from 'expo-maps';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Icon, KeyboardAvoider, ModalHeader, Screen, Text, TextField } from '@/components/ui';
import type { Place } from '@/features/entries/types';
import { pickerStart, settlePlacePick } from '@/features/places/placePicker';
import { useMapLook } from '@/features/map/mapLook';
import { askForLocation, currentPlace, describePlace, findPlace, placeLabel } from '@/features/places/places';
import { t } from '@/i18n';
import { tapFeedback } from '@/lib/haptics';
import { colors, radii, spacing, themed } from '@/theme';

// Close enough to tell one street from the next.
const STREET_ZOOM = 16;
// Where the map opens with no pin and no location to go on.
const FALLBACK: Place = { latitude: 41.0082, longitude: 28.9784, district: null, city: null, country: null };

const hasMap = Platform.OS === 'ios';

// Picks where a coffee was had: the map moves under a pin fixed in its
// middle, and the spot under the pin is the answer. An address typed in or
// "where I am" moves the map there.
export default function PlaceScreen() {
  const insets = useSafeAreaInsets();
  const look = useMapLook({ isMyLocationEnabled: true, selectionEnabled: false });
  const [start] = useState(pickerStart);
  const [place, setPlace] = useState<Place | null>(start);
  const [camera, setCamera] = useState<CameraPosition>(() => cameraAt(start ?? FALLBACK));
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const settled = useRef(false);
  // Naming the spot under the pin takes a moment; only the latest counts.
  const naming = useRef(0);

  // Closed any other way than with a spot, the form keeps what it had.
  useEffect(
    () => () => {
      if (!settled.current) settlePlacePick(null);
    },
    [],
  );

  const moveTo = (next: Place) => {
    setPlace(next);
    setCamera(cameraAt(next));
  };

  // With nothing to open on, the map goes to where the user is.
  useEffect(() => {
    if (start) return;
    let current = true;
    currentPlace().then((here) => {
      if (current && here) moveTo(here);
    });
    return () => {
      current = false;
    };
  }, [start]);

  const useHere = async () => {
    setMessage(null);
    setLocating(true);
    try {
      if (!(await askForLocation())) {
        setMessage(t('place.denied'));
        return;
      }
      const here = await currentPlace();
      if (here) moveTo(here);
    } finally {
      setLocating(false);
    }
  };

  const search = async () => {
    if (!query.trim()) return;
    setMessage(null);
    setSearching(true);
    try {
      const found = await findPlace(query);
      if (found) moveTo(found);
      else setMessage(t('place.picker.notFound'));
    } finally {
      setSearching(false);
    }
  };

  const onMoved = async (latitude: number, longitude: number) => {
    const ticket = ++naming.current;
    const named = await describePlace({ latitude, longitude });
    if (ticket === naming.current) setPlace(named);
  };

  const done = () => {
    if (!place) return;
    tapFeedback();
    settled.current = true;
    settlePlacePick(place);
    router.back();
  };

  const label = place ? (placeLabel(place) ?? t('place.unnamed')) : null;

  return (
    <Screen padded={false} edges={['top']}>
      <ModalHeader title={t('place.picker.title')} />
      <KeyboardAvoider>
        <View style={styles.search}>
          <TextField
            label={t('place.picker.search')}
            placeholder={t('place.picker.search')}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            onSubmitEditing={search}
            editable={!searching}
            autoCorrect={false}
          />
          {message ? (
            <Text variant="small" color="textSecondary" accessibilityLiveRegion="polite">
              {message}
            </Text>
          ) : null}
        </View>

        {hasMap ? (
          <View style={styles.mapFrame}>
            <AppleMaps.View
              style={styles.map}
              cameraPosition={camera}
              uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false }}
              {...look}
              onCameraMove={({ coordinates }) => {
                if (coordinates.latitude !== undefined && coordinates.longitude !== undefined) {
                  onMoved(coordinates.latitude, coordinates.longitude);
                }
              }}
            />
            {/* The pin stays put while the map moves under it; its point sits
                on the middle of the map. */}
            <View pointerEvents="none" style={styles.pinSpot}>
              <View style={styles.pin}>
                <Icon name="pin" size={40} color="accent" strokeWidth={2} />
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.noMap}>
            <Icon name="map" size={32} color="textMuted" />
            <Text variant="small" color="textSecondary" align="center">
              {t('place.picker.noMap')}
            </Text>
          </View>
        )}

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.spot}>
            <Icon name="pin" size={20} color="textSecondary" />
            <Text variant="bodyStrong" numberOfLines={1} style={styles.spotText}>
              {label ?? t('place.picker.hint')}
            </Text>
          </View>
          <View style={styles.buttons}>
            <Button
              label={t('place.picker.here')}
              variant="secondary"
              loading={locating}
              onPress={useHere}
              style={styles.button}
            />
            <Button label={t('place.picker.done')} disabled={!place} onPress={done} style={styles.button} />
          </View>
        </View>
      </KeyboardAvoider>
    </Screen>
  );
}

function cameraAt(place: Place): CameraPosition {
  return { coordinates: { latitude: place.latitude, longitude: place.longitude }, zoom: STREET_ZOOM };
}

const PIN = 40;

const styles = themed(() => ({
  search: {
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  mapFrame: {
    flex: 1,
    marginHorizontal: spacing.screen,
    borderRadius: radii.frame,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  map: {
    flex: 1,
  },
  pinSpot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Lifted by half its height, so the tip, not the middle, marks the spot.
  pin: {
    marginBottom: PIN,
  },
  noMap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xxl,
  },
  footer: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  spot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  spotText: {
    flex: 1,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  button: {
    flex: 1,
  },
}));
