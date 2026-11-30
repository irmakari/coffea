import { AppleMaps } from 'expo-maps';

import { useTheme } from '@/features/theme/theme';
import { isDarkTheme } from '@/theme';

type Properties = NonNullable<AppleMaps.MapProps['properties']>;

// How every map in the app looks: flat and muted, so the stickers on it
// stand out, with cafés and bakeries the only places it names, and dark
// when the app is. expo-maps does not export the enums for emphasis and
// places, so their values are written as the strings they stand for.
const look: Properties = {
  emphasis: 'MUTED' as Properties['emphasis'],
  elevation: AppleMaps.MapStyleElevation.FLAT,
  pointsOfInterest: {
    including: ['CAFE', 'BAKERY'] as NonNullable<Properties['pointsOfInterest']>['including'],
  },
};

// Spread onto an `AppleMaps.View`; `properties` adds to the shared look.
export function useMapLook(properties: Properties = {}) {
  // Read so the map follows a change of theme.
  useTheme();
  return {
    colorScheme: isDarkTheme() ? AppleMaps.MapColorScheme.DARK : AppleMaps.MapColorScheme.LIGHT,
    properties: { ...look, ...properties },
  };
}
