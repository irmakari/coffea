import { AppleMaps } from 'expo-maps';
import { Platform, View } from 'react-native';

import { Text } from '@/components/ui';
import type { Place } from '@/features/entries/types';
import { placeLabel } from '@/features/places/places';
import { t } from '@/i18n';
import { colors, radii, spacing, themed } from '@/theme';

import { useMapLook } from './mapLook';

const STREET_ZOOM = 15;

// One coffee's pin on a small map, with the area's name under it.
export function PlaceMap({ place, title }: { place: Place; title: string }) {
  const label = placeLabel(place) ?? t('place.unnamed');
  const coordinates = { latitude: place.latitude, longitude: place.longitude };
  const look = useMapLook({ selectionEnabled: false });
  return (
    <View style={styles.root}>
      {Platform.OS === 'ios' ? (
        <View style={styles.frame} pointerEvents="none" accessible accessibilityLabel={label}>
          <AppleMaps.View
            style={styles.map}
            cameraPosition={{ coordinates, zoom: STREET_ZOOM }}
            markers={[
              { id: 'coffee', coordinates, title, systemImage: 'cup.and.saucer.fill', tintColor: colors.accent },
            ]}
            uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false }}
            {...look}
          />
        </View>
      ) : null}
      <Text variant="subheading">{label}</Text>
    </View>
  );
}

const styles = themed(() => ({
  root: {
    gap: spacing.sm,
  },
  frame: {
    height: 160,
    borderRadius: radii.control,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  map: {
    flex: 1,
  },
}));
