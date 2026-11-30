import { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { FormRow, FormRule } from '@/features/entries/FormCard';
import type { Place } from '@/features/entries/types';
import { t } from '@/i18n';
import { colors, radii, spacing, themed } from '@/theme';

import { rememberMapSharing } from './mapSharing';
import { pickPlace } from './placePicker';
import { askForLocation, currentPlace, locationAllowed, placeLabel } from './places';

type PlaceFieldProps = {
  place: Place | null;
  showOnMap: boolean;
  // False for a coffee at home, which only the user sees on their map.
  shareable: boolean;
  // Fills the pin in from where the phone is, when the app may already ask.
  // Only for a coffee being had now.
  autoFill: boolean;
  // `byUser` is false for the pin filled in on its own, which is not an
  // edit the form should ask about before being left.
  onChange: (changes: { place?: Place | null; showOnMap?: boolean }, byUser: boolean) => void;
};

// Where the coffee was had, as a pin on the coffee map, and whether friends
// see it there.
export function PlaceField({ place, showOnMap, shareable, autoFill, onChange }: PlaceFieldProps) {
  const [finding, setFinding] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!autoFill || place) return;
    let current = true;
    (async () => {
      if (!(await locationAllowed())) return;
      if (current) setFinding(true);
      const here = await currentPlace();
      if (!current) return;
      setFinding(false);
      if (here) onChange({ place: here }, false);
    })();
    return () => {
      current = false;
    };
    // Once, as the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const add = async () => {
    setFinding(true);
    const allowed = await askForLocation();
    const here = allowed ? await currentPlace() : null;
    setFinding(false);
    setDenied(!allowed);
    if (here) onChange({ place: here }, true);
    else change();
  };

  const change = async () => {
    const picked = await pickPlace(place);
    if (picked) onChange({ place: picked }, true);
  };

  const label = place ? (placeLabel(place) ?? t('place.unnamed')) : null;

  return (
    <>
      <View>
        <FormRow
          icon="pin"
          label={t('place.label')}
          value={finding ? t('place.finding') : (label ?? t('place.add'))}
          muted={!label}
          disabled={finding}
          onPress={place ? change : add}
          accessibilityHint={label ? t('place.change') : t('place.addHint')}
          trailing={
            place ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('place.remove')}
                onPress={() => onChange({ place: null }, true)}
                hitSlop={12}
                style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
              >
                <Icon name="close" size={12} color="textSecondary" strokeWidth={2} />
              </Pressable>
            ) : (
              <Icon name="plus" size={18} color="textMuted" />
            )
          }
        />
        {denied || (place && !shareable) ? (
          <Text variant="small" color="textSecondary" style={styles.note}>
            {t(denied ? 'place.denied' : 'place.homeOnly')}
          </Text>
        ) : null}
      </View>
      {place && shareable ? <FormRule /> : null}
      {place && shareable ? (
        <FormRow
          icon="friends"
          label={t('place.showOnMap')}
          trailing={
            <Switch
              accessibilityLabel={t('place.showOnMap')}
              accessibilityHint={t(showOnMap ? 'place.showOnMapOn' : 'place.showOnMapOff')}
              value={showOnMap}
              onValueChange={(value) => {
                rememberMapSharing(value);
                onChange({ showOnMap: value }, true);
              }}
              trackColor={{ true: colors.accent, false: colors.border }}
              thumbColor={colors.surface}
              ios_backgroundColor={colors.border}
            />
          }
        />
      ) : null}
    </>
  );
}

const styles = themed(() => ({
  clear: {
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    backgroundColor: colors.sheet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  note: {
    paddingBottom: spacing.md,
  },
}));
