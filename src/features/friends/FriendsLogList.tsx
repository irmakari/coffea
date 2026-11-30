import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInLeft, FadeInRight, ZoomIn } from 'react-native-reanimated';

import { Avatar, BottomSheet, CupMark, Icon, SectionHeader, Text } from '@/components/ui';
import { activityWhen, coffeeName } from '@/features/album/FriendsAlbum';
import { servedAs } from '@/features/album/FriendCoffeeSheet';
import { slotNumber } from '@/features/album/album';
import { useAuth } from '@/features/auth/AuthProvider';
import { useEntries } from '@/features/entries/EntriesProvider';
import { StickerImage } from '@/features/entries/StickerReveal';
import { useSticker } from '@/features/entries/sticker';
import { MAX_RATING } from '@/features/entries/types';
import { useProfile } from '@/features/profile/ProfileProvider';
import { formatDate, formatNumber, t } from '@/i18n';
import { tapFeedback } from '@/lib/haptics';
import { colors, contentColumn, fonts, radii, sizes, spacing, themed } from '@/theme';

import { personName } from './friendsApi';
import { fetchFriendsLog, groupLog, mergeLogs, ownLog, type LogGroup, type LoggedCoffee } from './friendsLogApi';
import {
  fetchReactions,
  react,
  reactionEmoji,
  reactionKinds,
  reactionLabel,
  reactionSummary,
  type Reaction,
  type ReactionKind,
} from './reactions';

type Status = 'loading' | 'ready' | 'error';

// Friends' coffees, loaded whenever the friends tab comes into view, with the
// user's own among them.
export function useFriendsLog() {
  const { session } = useAuth();
  const { profile } = useProfile();
  const { entries } = useEntries();
  const [coffees, setCoffees] = useState<LoggedCoffee[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  const generation = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++generation.current;
    try {
      const latest = await fetchFriendsLog();
      if (mine !== generation.current) return;
      setCoffees(latest);
      setStatus('ready');
    } catch {
      if (mine === generation.current) setStatus('error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const me = session?.user.id;
  const all = me
    ? mergeLogs(
        coffees,
        ownLog(entries, {
          id: me,
          username: profile.username,
          displayName: profile.displayName,
          avatarPath: profile.avatarPath,
          avatarUrl: profile.avatarUrl,
        }),
      )
    : coffees;

  const { reactions, toggleReaction } = useReactions(all);

  return { coffees: all, groups: groupLog(all), status, reload, me, reactions, toggleReaction };
}

// The reactions on these coffees, asked for again whenever the list changes,
// and a way to add or change the user's own.
export function useReactions(coffees: { id: string }[]) {
  const { session } = useAuth();
  const { profile } = useProfile();
  const me = session?.user.id;
  // The reactions on everything in the list, asked for again whenever the
  // list itself changes.
  const [reactions, setReactions] = useState<Map<string, Reaction[]>>(new Map());
  const ids = coffees.map((coffee) => coffee.id).join(',');
  useEffect(() => {
    if (!ids) return;
    let current = true;
    fetchReactions(ids.split(',')).then(
      (loaded) => {
        if (current) setReactions(loaded);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [ids]);

  // Shown at once, and put back if the server says no.
  const toggleReaction = useCallback(
    async (coffee: LoggedCoffee, kind: ReactionKind) => {
      if (!me) return;
      const before = reactions.get(coffee.id) ?? [];
      const mine = before.find((reaction) => reaction.userId === me);
      const others = before.filter((reaction) => reaction.userId !== me);
      const next =
        mine?.kind === kind
          ? others
          : [
              {
                entryId: coffee.id,
                userId: me,
                username: profile.username,
                displayName: profile.displayName,
                kind,
              },
              ...others,
            ];
      const apply = (list: Reaction[]) => setReactions((map) => new Map(map).set(coffee.id, list));
      apply(next);
      tapFeedback();
      try {
        await react(coffee.id, kind);
      } catch {
        apply(before);
      }
    },
    [me, reactions, profile.username, profile.displayName],
  );

  return { reactions, toggleReaction };
}

function dayOf(iso: string) {
  const at = new Date(iso);
  return `${at.getFullYear()}-${at.getMonth()}-${at.getDate()}`;
}

// The coffee a friend had on a day the user had the same: "you both had a
// Flat White". Null on days with nothing in common.
function twinOf(group: LogGroup, own: Map<string, Set<string>>): string | null {
  for (const coffee of group.coffees) {
    const kind = (coffee.type ?? coffee.name).trim().toLowerCase();
    if (own.get(dayOf(coffee.consumedAt))?.has(kind)) return coffee.type ? coffeeName(coffee.type) : coffee.name;
  }
  return null;
}

// The reactions on some coffees, small, as they sit under a line.
function ReactionPills({ reactions }: { reactions: Reaction[] }) {
  const summary = reactionSummary(reactions);
  if (summary.length === 0) return null;
  return (
    <View style={styles.pills}>
      {summary.map(({ kind, count }) => (
        <Animated.View key={kind} entering={ZoomIn.springify().damping(12)} style={styles.pill}>
          <Text variant="caption">
            {reactionEmoji[kind]} {formatNumber(count)}
          </Text>
        </Animated.View>
      ))}
    </View>
  );
}

// "2 Turkish Coffee · Latte": what was drunk, the most-had first.
function summary(coffees: LoggedCoffee[]) {
  const counts = new Map<string, number>();
  for (const coffee of coffees) {
    const name = coffee.type ? coffeeName(coffee.type) : coffee.name;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => (count > 1 ? `${formatNumber(count)} ${name}` : name))
    .join(' · ');
}

// A coffee's sticker where there is one, a friend's as they shared it and
// the user's own cut from their photo here; else the drawing of the drink.
// The white edge is drawn only where it is large enough to show.
function CoffeeMark({ coffee, size }: { coffee: LoggedCoffee; size: number }) {
  const own = useSticker(coffee.photo?.url ?? null, coffee.photo?.path ?? null);
  const uri = coffee.stickerUrl ?? own;
  if (!uri) return <CupMark drink={coffee.type ?? coffee.name} size={size} />;
  return (
    <View style={{ width: size, height: size }}>
      <StickerImage uri={uri} cacheKey={coffee.stickerPath ?? undefined} edge={size >= 52} />
    </View>
  );
}

// Up to three cups, overlapping, for the drinks of one line.
function Cups({ coffees }: { coffees: LoggedCoffee[] }) {
  const shown = coffees.slice(0, 3);
  return (
    <View style={[styles.cups, { width: 40 + (shown.length - 1) * 18 }]}>
      {shown.map((coffee, index) => (
        <View key={coffee.id} style={[styles.cup, { left: index * 18, zIndex: shown.length - index }]}>
          <CoffeeMark coffee={coffee} size={40} />
        </View>
      ))}
    </View>
  );
}

// A line of the list. The user's own read "You had …".
function GroupRow({
  group,
  own,
  last,
  reactions,
  twin,
  onPress,
}: {
  group: LogGroup;
  own: boolean;
  last: boolean;
  reactions: Reaction[];
  twin: string | null;
  onPress: () => void;
}) {
  const [latest] = group.coffees;
  const firsts = group.coffees.filter((coffee) => coffee.albumNumber !== null);
  const name = personName(group.person);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, last && styles.rowLast, pressed && styles.pressed]}
    >
      <Avatar uri={group.person.avatarUrl} cacheKey={group.person.avatarPath} name={name} size={40} />
      <View style={styles.rowText}>
        <Text numberOfLines={2}>
          <Text style={styles.strong}>{own ? t('feed.you') : name}</Text>
          {t('friendsLog.had')}
          <Text style={styles.strong}>{summary(group.coffees)}</Text>
          {t(own ? 'friendsLog.hadAfterOwn' : 'friendsLog.hadAfter')}
        </Text>
        <View style={styles.meta}>
          <Text variant="caption" color="textMuted">
            {activityWhen(latest.consumedAt)} · {formatDate(latest.consumedAt, 'time')}
          </Text>
        </View>
        {twin ? (
          <View style={styles.twin}>
            <Text variant="caption" color="text">
              {t('reactions.twin', { name: twin })}
            </Text>
          </View>
        ) : null}
        <ReactionPills reactions={reactions} />
        {firsts.length > 0 ? (
          <View style={styles.badge}>
            <Text variant="caption" color="boardAccent">
              {firsts.length === 1
                ? t(own ? 'friendsLog.own.newCard' : 'friendsLog.newCard', {
                    number: slotNumber(firsts[0].albumNumber ?? 0),
                  })
                : t(own ? 'friendsLog.own.newCards' : 'friendsLog.newCards', {
                    count: formatNumber(firsts.length),
                  })}
            </Text>
          </View>
        ) : null}
      </View>
      <Cups coffees={group.coffees} />
    </Pressable>
  );
}

function Stars({ rating, size }: { rating: number; size: number }) {
  return (
    <View style={styles.stars} accessibilityLabel={t('entry.rating.value', { count: rating })}>
      {Array.from({ length: MAX_RATING }, (_, index) => (
        <Icon
          key={index}
          name="star"
          size={size}
          filled={index < rating}
          color={index < rating ? 'text' : 'placeholder'}
          strokeWidth={1.25}
        />
      ))}
    </View>
  );
}

// One coffee among a day's, to pick for its details.
function CoffeeItem({
  coffee,
  reactions,
  who,
  onPress,
}: {
  coffee: LoggedCoffee;
  reactions: Reaction[];
  // Who had it, for a list mixing people; on the day, only the time.
  who?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View>
        <CoffeeMark coffee={coffee} size={52} />
        {/* Whose it is, in the corner, the way the map pins it. */}
        {who ? (
          <View style={styles.itemFace}>
            <Avatar
              uri={coffee.person.avatarUrl}
              cacheKey={coffee.person.avatarPath}
              name={personName(coffee.person)}
              size={20}
            />
          </View>
        ) : null}
      </View>
      <View style={styles.coffeeText}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {coffee.name}
        </Text>
        <Text variant="caption" color="textSecondary" numberOfLines={1}>
          {who
            ? `${who} · ${formatDate(coffee.consumedAt, 'dayShort')}`
            : formatDate(coffee.consumedAt, 'time')}
        </Text>
        {coffee.rating ? <Stars rating={coffee.rating} size={12} /> : null}
        <ReactionPills reactions={reactions} />
      </View>
      <Icon name="chevronRight" size={16} color="textMuted" />
    </Pressable>
  );
}

// One coffee as its owner filled it in: rating, how it was served, the note.
// The row of reactions under a friend's coffee, the user's own one filled.
function ReactionBar({
  reactions,
  me,
  onReact,
}: {
  reactions: Reaction[];
  me: string | undefined;
  onReact: (kind: ReactionKind) => void;
}) {
  const mine = reactions.find((reaction) => reaction.userId === me)?.kind;
  return (
    <View style={styles.reactionBar} accessibilityRole="radiogroup">
      {reactionKinds.map((kind) => {
        const picked = mine === kind;
        const count = reactions.filter((reaction) => reaction.kind === kind).length;
        return (
          <Pressable
            key={kind}
            accessibilityRole="radio"
            accessibilityState={{ checked: picked }}
            accessibilityLabel={reactionLabel(kind)}
            onPress={() => onReact(kind)}
            style={({ pressed }) => [styles.reaction, picked && styles.reactionPicked, pressed && styles.pressed]}
          >
            {picked ? (
              <Animated.Text entering={ZoomIn.springify().damping(8)} style={styles.reactionEmoji}>
                {reactionEmoji[kind]}
              </Animated.Text>
            ) : (
              <Text style={styles.reactionEmoji}>{reactionEmoji[kind]}</Text>
            )}
            <Text variant="caption" color={picked ? 'text' : 'textSecondary'} numberOfLines={1}>
              {count > 0 ? `${reactionLabel(kind)} · ${formatNumber(count)}` : reactionLabel(kind)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Who reacted to one of the user's own coffees, and how.
function ReactionList({ reactions }: { reactions: Reaction[] }) {
  return (
    <View style={styles.note}>
      <Text variant="label" color="textSecondary">
        {t('reactions.title')}
      </Text>
      {reactions.length === 0 ? (
        <Text color="textSecondary">{t('reactions.none')}</Text>
      ) : (
        reactions.map((reaction) => (
          <Text key={reaction.userId}>
            {reactionEmoji[reaction.kind]}{' '}
            <Text style={styles.strong}>{personName({ username: reaction.username, displayName: reaction.displayName })}</Text>{' '}
            {t(`reactions.said.${reaction.kind}`)}
          </Text>
        ))
      )}
    </View>
  );
}

function CoffeeDetails({
  coffee,
  own,
  reactions,
  me,
  onReact,
}: {
  coffee: LoggedCoffee;
  own: boolean;
  reactions: Reaction[];
  me: string | undefined;
  onReact: (kind: ReactionKind) => void;
}) {
  const rows = servedAs(coffee);
  return (
    <View style={styles.details}>
      <View style={styles.coffeeHead}>
        <CoffeeMark coffee={coffee} size={88} />
        <View style={styles.coffeeText}>
          {coffee.albumNumber !== null ? (
            <Text variant="caption" color="textSecondary">
              {t(own ? 'friendsLog.own.newCard' : 'friendsLog.newCard', {
                number: slotNumber(coffee.albumNumber),
              })}
            </Text>
          ) : null}
          <Text variant="title" numberOfLines={2}>
            {coffee.name}
          </Text>
          <Text variant="small" color="textSecondary">
            {formatDate(coffee.consumedAt, 'dayShort')} · {formatDate(coffee.consumedAt, 'time')}
          </Text>
        </View>
      </View>

      {coffee.rating || rows.length > 0 ? (
        <View style={styles.table}>
          {coffee.rating ? (
            <View style={styles.tableRow}>
              <Text variant="label" color="textSecondary">
                {t('friendCoffee.rating')}
              </Text>
              <Stars rating={coffee.rating} size={18} />
            </View>
          ) : null}
          {rows.map((row) => (
            <View key={row.label} style={styles.tableRow}>
              <Text variant="label" color="textSecondary">
                {row.label}
              </Text>
              <Text variant="bodyStrong">{row.value}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {coffee.notes ? (
        <View style={styles.note}>
          <Text variant="label" color="textSecondary">
            {t('friendCoffee.note')}
          </Text>
          <Text>{coffee.notes}</Text>
        </View>
      ) : null}

      {own ? <ReactionList reactions={reactions} /> : <ReactionBar reactions={reactions} me={me} onReact={onReact} />}
    </View>
  );
}

// Who had a coffee and when, with a way to their page when it is a friend.
function PersonHead({
  person,
  at,
  own,
  onLeave,
}: {
  person: LoggedCoffee['person'];
  at: string;
  own: boolean;
  // Closes the sheet before going to the friend's page.
  onLeave: () => void;
}) {
  const name = personName(person);
  return (
    <>
      <Avatar uri={person.avatarUrl} cacheKey={person.avatarPath} name={name} size={36} />
      <View style={styles.coffeeText}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {own ? t('feed.you') : name}
        </Text>
        <Text variant="caption" color="textSecondary">
          {formatDate(at, 'day')}
        </Text>
      </View>
      {own ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onLeave();
            router.push({ pathname: '/friends/[id]', params: { id: person.id } });
          }}
          hitSlop={spacing.sm}
        >
          <Text variant="label" color="textSecondary">
            {t('friendsLog.profile')}
          </Text>
        </Pressable>
      )}
    </>
  );
}

// Coffees listed first, each opening on a tap, with a way back to the list.
// `head` sits beside the way back; `footer` under everything.
export function CoffeesSheet({
  visible,
  head,
  footer,
  coffees,
  me,
  reactions,
  onReact,
  showWho = false,
  onClose,
}: {
  visible: boolean;
  head: ReactNode;
  footer?: ReactNode;
  coffees: LoggedCoffee[];
  me: string | undefined;
  reactions: Map<string, Reaction[]>;
  onReact: (coffee: LoggedCoffee, kind: ReactionKind) => void;
  // Names who had each coffee, where the list holds more than one person's.
  showWho?: boolean;
  onClose: () => void;
}) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = coffees.find((coffee) => coffee.id === pickedId) ?? null;

  const close = () => {
    setPickedId(null);
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={close}>
      {visible ? (
        <View style={[contentColumn, styles.sheet]}>
          <View style={styles.sheetHead}>
            {picked ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.back')}
                onPress={() => setPickedId(null)}
                hitSlop={spacing.md}
              >
                <Icon name="chevronLeft" size={22} />
              </Pressable>
            ) : null}
            {/* A coffee picked from a list of several people's says whose it is. */}
            {picked && showWho ? (
              <PersonHead person={picked.person} at={picked.consumedAt} own={picked.person.id === me} onLeave={close} />
            ) : (
              head
            )}
          </View>

          {picked ? (
            <Animated.View key={picked.id} entering={FadeInRight.duration(220)}>
              <CoffeeDetails
                coffee={picked}
                own={picked.person.id === me}
                reactions={reactions.get(picked.id) ?? []}
                me={me}
                onReact={(kind) => onReact(picked, kind)}
              />
            </Animated.View>
          ) : (
            <Animated.View entering={FadeInLeft.duration(220)}>
              {coffees.map((coffee) => (
                <CoffeeItem
                  key={coffee.id}
                  coffee={coffee}
                  reactions={reactions.get(coffee.id) ?? []}
                  who={showWho ? (coffee.person.id === me ? t('feed.you') : personName(coffee.person)) : undefined}
                  onPress={() => setPickedId(coffee.id)}
                />
              ))}
            </Animated.View>
          )}

          {footer}
        </View>
      ) : null}
    </BottomSheet>
  );
}

// A friend's day: their coffees, under who had them and when.
function GroupSheet({
  group,
  own,
  coffees,
  reactions,
  me,
  onReact,
  onClose,
}: {
  group: LogGroup | null;
  own: boolean;
  coffees: LoggedCoffee[];
  reactions: Map<string, Reaction[]>;
  me: string | undefined;
  onReact: (coffee: LoggedCoffee, kind: ReactionKind) => void;
  onClose: () => void;
}) {
  const { profile } = useProfile();
  // Read from the list, so a reload is shown.
  const shown = group ? coffees.filter((coffee) => group.coffees.some((item) => item.id === coffee.id)) : [];

  return (
    <CoffeesSheet
      visible={!!group}
      coffees={shown}
      me={me}
      reactions={reactions}
      onReact={onReact}
      onClose={onClose}
      head={
        group ? <PersonHead person={group.person} at={group.coffees[0].consumedAt} own={own} onLeave={onClose} /> : null
      }
      footer={
        <Text variant="caption" color="textMuted">
          {own ? t(profile.shareLogs ? 'friendsLog.share.on' : 'friendsLog.share.off') : t('friendCoffee.privacy')}
        </Text>
      }
    />
  );
}

// Friends' coffees and the user's own, newest first, a line per person per
// day.
export function FriendsLogList({
  groups,
  coffees,
  me,
  reactions,
  onReact,
}: {
  groups: LogGroup[];
  coffees: LoggedCoffee[];
  // The user's id, so their own lines are drawn as theirs.
  me: string | undefined;
  reactions: Map<string, Reaction[]>;
  onReact: (coffee: LoggedCoffee, kind: ReactionKind) => void;
}) {
  const [openedKey, setOpenedKey] = useState<string | null>(null);
  // What the user had on each day, to spot a friend having the same.
  const ownByDay = new Map<string, Set<string>>();
  for (const coffee of coffees) {
    if (coffee.person.id !== me) continue;
    const day = dayOf(coffee.consumedAt);
    const kinds = ownByDay.get(day) ?? new Set<string>();
    kinds.add((coffee.type ?? coffee.name).trim().toLowerCase());
    ownByDay.set(day, kinds);
  }
  // Looked up afresh, so a group gone after a reload closes its sheet.
  const opened = groups.find((group) => group.key === openedKey) ?? null;

  return (
    <View>
      <SectionHeader large title={t('activity.title')} />
      {groups.length === 0 ? (
        <Text color="textSecondary">{t('friendsLog.empty')}</Text>
      ) : (
        groups.map((group, index) => (
          <GroupRow
            key={group.key}
            group={group}
            own={group.person.id === me}
            last={index === groups.length - 1}
            reactions={group.coffees.flatMap((coffee) => reactions.get(coffee.id) ?? [])}
            twin={group.person.id === me ? null : twinOf(group, ownByDay)}
            onPress={() => setOpenedKey(group.key)}
          />
        ))
      )}
      <GroupSheet
        group={opened}
        own={!!opened && opened.person.id === me}
        coffees={coffees}
        reactions={reactions}
        me={me}
        onReact={onReact}
        onClose={() => setOpenedKey(null)}
      />
    </View>
  );
}

const styles = themed(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: sizes.hairline,
    borderBottomColor: colors.border,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  pressed: {
    opacity: 0.7,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  strong: {
    fontFamily: fonts.sansStrong,
  },
  meta: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  badge: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radii.pill,
    // The leaderboard's dark card, so a new album coffee reads as an award.
    backgroundColor: colors.boardCard,
  },
  cups: {
    height: 44,
  },
  cup: {
    position: 'absolute',
    top: 2,
  },
  sheet: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  itemFace: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    borderRadius: radii.pill,
    borderWidth: 2,
    // The sheet's own colour, so the face looks cut out of the cup.
    borderColor: colors.surface,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: sizes.hairline,
    borderBottomColor: colors.border,
  },
  details: {
    gap: spacing.lg,
  },
  coffeeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  coffeeText: {
    flex: 1,
    gap: 2,
  },
  table: {
    borderTopWidth: sizes.hairline,
    borderTopColor: colors.border,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderBottomWidth: sizes.hairline,
    borderBottomColor: colors.border,
  },
  note: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radii.frame,
    backgroundColor: colors.background,
  },
  stars: {
    flexDirection: 'row',
    gap: 2,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  pill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: sizes.hairline,
    borderColor: colors.border,
  },
  twin: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.highlight,
  },
  reactionBar: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  reaction: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.sm,
    borderRadius: radii.control,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  reactionPicked: {
    borderColor: colors.accent,
    backgroundColor: colors.highlight,
  },
  reactionEmoji: {
    fontSize: 24,
    lineHeight: 30,
  },
}));
