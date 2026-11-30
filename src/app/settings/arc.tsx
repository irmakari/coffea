import { Pressable, useWindowDimensions, View } from 'react-native';

import { CupMark, PageHeader, Screen, Text } from '@/components/ui';
import { coffeeName } from '@/features/album/FriendsAlbum';
import { ARC_DRINKS, setArcDrinks, useArcDrinks, useArcOptions, useChosenArcDrinks } from '@/features/entries/arcDrinks';
import { formatNumber, t } from '@/i18n';
import { tapFeedback } from '@/lib/haptics';
import { colors, contentColumn, radii, spacing, themed } from '@/theme';

const COLUMNS = 3;

// The coffees that fan out over the tab bar's cup when it is held. Tapped in
// the order they should fan out, up to seven; with none picked the journal
// decides, as before.
export default function ArcScreen() {
  const picked = useChosenArcDrinks();
  const shown = useArcDrinks();
  const options = useArcOptions();
  const { width } = useWindowDimensions();
  const column = Math.min(width, contentColumn.maxWidth) - spacing.screen * 2;
  const tile = (column - spacing.md * (COLUMNS - 1)) / COLUMNS;
  const full = picked.length >= ARC_DRINKS;

  const toggle = (drink: string) => {
    tapFeedback();
    if (picked.includes(drink)) {
      setArcDrinks(picked.filter((other) => other !== drink));
    } else if (!full) {
      setArcDrinks([...picked, drink]);
    }
  };

  const rows: string[][] = [];
  for (let index = 0; index < options.length; index += COLUMNS) rows.push(options.slice(index, index + COLUMNS));

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <PageHeader padded={false} title={t('settings.arc.title')} subtitle={t('settings.arc.body')} />

      {/* What holding the cup shows now, in order. */}
      <View style={styles.preview}>
        {/* One line either way, so picking the first coffee does not move the grid. */}
        <View style={styles.previewHead}>
          <Text variant="label" color="textSecondary">
            {picked.length > 0
              ? t('settings.arc.picked', { count: formatNumber(picked.length), max: formatNumber(ARC_DRINKS) })
              : t('settings.arc.automatic')}
          </Text>
          {picked.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setArcDrinks([])}
              hitSlop={spacing.sm}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Text variant="label" style={styles.reset}>
                {t('settings.arc.reset')}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.previewRow}>
          {shown.map((drink) => (
            <CupMark key={drink} drink={drink} size={38} />
          ))}
        </View>
      </View>

      <View style={styles.grid}>
        {rows.map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map((drink) => {
              const order = picked.indexOf(drink);
              const selected = order >= 0;
              const label = coffeeName(drink);
              return (
                <Pressable
                  key={drink}
                  accessibilityRole="checkbox"
                  accessibilityLabel={label}
                  accessibilityState={{ checked: selected, disabled: full && !selected }}
                  onPress={() => toggle(drink)}
                  style={({ pressed }) => [
                    styles.cell,
                    full && !selected && styles.dimmed,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[styles.tile, selected && styles.tileSelected]}>
                    <CupMark drink={drink} size={Math.round(tile * 0.62)} />
                    {selected ? (
                      <View style={styles.badge}>
                        <Text variant="caption" color="textOnAccent">
                          {formatNumber(order + 1)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    variant={selected ? 'label' : 'caption'}
                    color={selected ? 'text' : 'textSecondary'}
                    align="center"
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
            {/* Keeps a short last row's tiles the size of the rest. */}
            {Array.from({ length: COLUMNS - row.length }, (_, index) => (
              <View key={`gap-${index}`} style={styles.cell} />
            ))}
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  preview: {
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xl,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    borderRadius: radii.frame,
    backgroundColor: colors.surface,
  },
  previewHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  reset: {
    textDecorationLine: 'underline',
  },
  previewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 38,
  },
  grid: {
    marginTop: spacing.xl,
    gap: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  cell: {
    flex: 1,
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.7,
  },
  dimmed: {
    opacity: 0.4,
  },
  tile: {
    aspectRatio: 1,
    borderWidth: 2,
    borderColor: colors.highlight,
    borderRadius: radii.frame,
    backgroundColor: colors.highlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileSelected: {
    borderColor: colors.accent,
  },
  badge: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
