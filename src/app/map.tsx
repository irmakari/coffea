import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui';
import { CoffeeMapView } from '@/features/map/CoffeeMapView';
import { t } from '@/i18n';
import { colors, radii, sizes, themed } from '@/theme';

// The coffee map, edge to edge, with the way back over its corner.
export default function MapScreen() {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      <CoffeeMapView
        top={insets.top}
        leading={
          // Over a map a bare chevron gets lost, so this one sits on a disc.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={() => router.back()}
            hitSlop={8}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <Icon name="chevronLeft" size={22} strokeWidth={1.75} />
          </Pressable>
        }
      />
    </View>
  );
}

const styles = themed(() => ({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  back: {
    width: sizes.chip,
    height: sizes.chip,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  pressed: {
    opacity: 0.6,
  },
}));
