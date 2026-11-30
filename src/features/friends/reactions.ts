import { t } from '@/i18n';
import { supabase } from '@/lib/supabase';

export const reactionKinds = ['yum', 'want', 'same', 'fire'] as const;
export type ReactionKind = (typeof reactionKinds)[number];

export const reactionEmoji: Record<ReactionKind, string> = {
  yum: '😋',
  want: '🤤',
  same: '🙌',
  fire: '🔥',
};

export function reactionLabel(kind: ReactionKind) {
  return t(`reactions.kinds.${kind}`);
}

// One person's reaction to one coffee.
export type Reaction = {
  entryId: string;
  userId: string;
  username: string | null;
  displayName: string | null;
  kind: ReactionKind;
};

type Row = {
  entry_id: string;
  user_id: string;
  username: string | null;
  display_name: string | null;
  kind: string;
};

function isKind(value: string): value is ReactionKind {
  return (reactionKinds as readonly string[]).includes(value);
}

// The reactions on these coffees, by coffee, newest first. Empty where the
// server has none yet, so an older server only means no reactions.
export async function fetchReactions(entryIds: string[]): Promise<Map<string, Reaction[]>> {
  const byEntry = new Map<string, Reaction[]>();
  if (entryIds.length === 0) return byEntry;
  const { data, error } = await supabase.rpc('coffee_reactions_for', { entries: entryIds.slice(0, 200) });
  if (error) throw error;
  for (const row of (data ?? []) as Row[]) {
    if (!isKind(row.kind)) continue;
    const list = byEntry.get(row.entry_id) ?? [];
    list.push({
      entryId: row.entry_id,
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      kind: row.kind,
    });
    byEntry.set(row.entry_id, list);
  }
  return byEntry;
}

// Leaves a reaction, changes it, or with the same one again takes it back.
// Resolves to the reaction left, or null.
export async function react(entryId: string, kind: ReactionKind | null): Promise<ReactionKind | null> {
  const { data, error } = await supabase.rpc('react_to_coffee', { entry: entryId, reaction: kind });
  if (error) throw error;
  return typeof data === 'string' && isKind(data) ? data : null;
}

// "😋 2  🔥 1": the reactions on some coffees, the most left first.
export function reactionSummary(reactions: Reaction[]): { kind: ReactionKind; count: number }[] {
  const counts = new Map<ReactionKind, number>();
  for (const reaction of reactions) counts.set(reaction.kind, (counts.get(reaction.kind) ?? 0) + 1);
  return [...counts.entries()].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count);
}
