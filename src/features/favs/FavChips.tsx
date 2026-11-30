import { Pressable } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Chip, Icon, Text } from '@/components/ui';
import { coffeeLabel } from '@/features/profile/favoriteCoffee';
import { formatNumber, t } from '@/i18n';
import { colors, radii, spacing, themed } from '@/theme';

import { recipeLine, type Fav, type Recipe } from './favs';

type FavChipsProps = {
  // In the order to show them, the likeliest first.
  favs: Fav[];
  // The fav the form was last filled in from.
  pickedId: string | null;
  // A coffee had the same way again and again, offered as a fav.
  suggestion: { recipe: Recipe; count: number } | null;
  onPick: (fav: Fav) => void;
  onHold: (fav: Fav) => void;
  onKeepSuggestion: (recipe: Recipe) => void;
  onDismissSuggestion: (recipe: Recipe) => void;
};

// The user's favs, first among the types as tan chips with a star: a tap
// fills the form in with one, a hold opens it. Above them, once a coffee has
// been had the same way three times, a line offers to keep it as one.
// Laid out inside the types' own wrapping row.
export function FavChips({
  favs,
  pickedId,
  suggestion,
  onPick,
  onHold,
  onKeepSuggestion,
  onDismissSuggestion,
}: FavChipsProps) {
  return (
    <>
      {suggestion ? (
        <Animated.View entering={FadeIn.duration(300)} style={styles.suggestion}>
          <Icon name="star" size={16} color="text" />
          <Pressable
            accessibilityRole="button"
            onPress={() => onKeepSuggestion(suggestion.recipe)}
            style={styles.suggestionText}
          >
            <Text variant="label" numberOfLines={1}>
              {t('favs.suggestion.title', {
                name: [
                  suggestion.recipe.type ? coffeeLabel(suggestion.recipe.type) : suggestion.recipe.name,
                  recipeLine(suggestion.recipe),
                ]
                  .filter(Boolean)
                  .join(' · '),
              })}
            </Text>
            <Text variant="caption" color="textSecondary">
              {t('favs.suggestion.body', { count: formatNumber(suggestion.count) })}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('favs.suggestion.dismiss')}
            onPress={() => onDismissSuggestion(suggestion.recipe)}
            hitSlop={spacing.sm}
          >
            <Icon name="close" size={16} color="textSecondary" />
          </Pressable>
        </Animated.View>
      ) : null}
      {favs.map((fav) => (
        <Chip
          key={fav.id}
          label={fav.title}
          icon="star"
          accent
          selected={fav.id === pickedId}
          onPress={() => onPick(fav)}
          onLongPress={() => onHold(fav)}
          accessibilityHint={t('favs.chipHint')}
        />
      ))}
    </>
  );
}

const styles = themed(() => ({
  // The full width of the row, so the chips start below it.
  suggestion: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.highlight,
  },
  suggestionText: {
    flex: 1,
    gap: 1,
  },
}));

