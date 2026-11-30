import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';

import { CupMark, Text } from '@/components/ui';
import { coffeeLabel } from '@/features/profile/favoriteCoffee';
import { t } from '@/i18n';
import { colors, radii, spacing, themed } from '@/theme';

import { recipeLine, type Fav } from './favs';
import { fetchFriendFavs } from './favsApi';

// A friend's favs, as order slips: what to ask for at the counter when
// picking up a coffee for them. Shows nothing until there are some.
export function FriendFavs({ friendId, name }: { friendId: string; name: string }) {
  const [favs, setFavs] = useState<Fav[]>([]);

  useEffect(() => {
    let current = true;
    fetchFriendFavs(friendId).then(
      (loaded) => {
        if (current) setFavs(loaded);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [friendId]);

  if (favs.length === 0) return null;

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text variant="eyebrow" color="textSecondary">
          {t('favs.friend.title')}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {t('favs.friend.body', { name })}
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.bleed}>
        {favs.map((fav, index) => {
          const line = recipeLine(fav);
          return (
            <Animated.View
              key={fav.id}
              entering={FadeInRight.delay(index * 60).springify().damping(16)}
              style={styles.slip}
              accessible
              accessibilityLabel={`${fav.title}. ${fav.name}${line ? `, ${line}` : ''}`}
            >
              <CupMark drink={fav.type ?? fav.name} size={52} />
              <View style={styles.slipText}>
                <Text variant="bodyStrong" color="heroText" numberOfLines={1}>
                  {fav.title}
                </Text>
                <Text variant="small" color="heroText" numberOfLines={1}>
                  {fav.type ? coffeeLabel(fav.type) : fav.name}
                </Text>
                {line ? (
                  <Text variant="caption" color="heroTextSecondary" numberOfLines={2}>
                    {line}
                  </Text>
                ) : null}
              </View>
            </Animated.View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = themed(() => ({
  root: {
    gap: spacing.md,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  bleed: {
    marginHorizontal: -spacing.screen,
  },
  row: {
    paddingHorizontal: spacing.screen,
    gap: spacing.sm,
  },
  slip: {
    width: 236,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.frame - 6,
    borderCurve: 'continuous',
    backgroundColor: colors.hero,
  },
  slipText: {
    flex: 1,
    gap: 1,
  },
}));
