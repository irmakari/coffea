import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { Screen, showAlert } from '@/components/ui';
import { useEntries } from '@/features/entries/EntriesProvider';
import { EntryForm } from '@/features/entries/EntryForm';
import { isLogDraftDirty, setLogDraftDirty } from '@/features/entries/logDraft';
import { askForReviewAfterSaving } from '@/features/entries/reviewPrompt';
import { emptyDraft, isCoffeeType, type Entry, type EntryDraft } from '@/features/entries/types';
import { useProfile } from '@/features/profile/ProfileProvider';
import { successFeedback } from '@/lib/haptics';
import { buildAlbum, collectedCount } from '@/features/album/album';
import { revealNewCard } from '@/features/album/NewCardReveal';
import { celebrate } from '@/features/celebrate/Celebration';
import { computeStreak } from '@/features/stats/stats';
import { useHeroStatusBar } from '@/features/theme/theme';
import { formatNumber, t } from '@/i18n';
import { FavChips } from '@/features/favs/FavChips';
import { draftFromFav, favsForNow, recipeFromDraft, recipeKey, recipeLine, suggestedFav, type Fav } from '@/features/favs/favs';
import { FavSheet, type FavSheetTarget } from '@/features/favs/FavSheet';
import { useFavs } from '@/features/favs/FavsProvider';
import { askForLocation, currentPlace, isHappeningNow, locationUnasked } from '@/features/places/places';

// A form that already knows what is being drunk, named after it so that it
// can be saved as it stands.
function draftOf(drink: string, currency: string): EntryDraft {
  const draft = emptyDraft(currency);
  return isCoffeeType(drink)
    ? { ...draft, name: t(`coffeeTypes.${drink}`), type: drink }
    : { ...draft, name: drink, type: 'other', customType: drink };
}

// The same form, dated to a day picked in the diary. It keeps the time of
// day it is now, and never lands in the future.
function onDay(draft: EntryDraft, day: string): EntryDraft {
  const date = new Date(Number(day));
  if (Number.isNaN(date.getTime())) return draft;
  const now = new Date();
  date.setHours(now.getHours(), now.getMinutes(), 0, 0);
  return { ...draft, consumedAt: (date > now ? now : date).toISOString() };
}

// What saving this coffee did: grew the streak, started one, or added to today.
function celebrationLine(before: ReturnType<typeof computeStreak>, after: Entry[]): string {
  const streak = computeStreak(after);
  if (streak.current > before.current) {
    return streak.current === 1 ? t('celebrate.streakStart') : t('celebrate.streakUp', { count: formatNumber(streak.current) });
  }
  const now = new Date();
  const today = after.filter((entry) => new Date(entry.consumedAt).toDateString() === now.toDateString()).length;
  return today === 1 ? t('celebrate.today.one') : t('celebrate.today.other', { count: formatNumber(today) });
}

export default function LogCoffeeScreen() {
  const { add, entries } = useEntries();
  const { profile } = useProfile();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A tab stays mounted, so the form is swapped for an empty one after each
  // save. Leaving the tab halfway keeps what was typed.
  const [formKey, setFormKey] = useState(0);
  useHeroStatusBar();

  // Set when a coffee is picked from the tab bar's long-press menu, a day
  // from the diary, or a coffee ticked off the bucket list. `at` changes with
  // every such start; once that start has been saved it is spent, and the
  // form after it starts empty.
  const { drink, day, name, cafe, at } = useLocalSearchParams<{
    drink?: string;
    day?: string;
    name?: string;
    cafe?: string;
    at?: string;
  }>();
  const [spent, setSpent] = useState<string | null>(null);
  const started = !!at && at !== spent;

  const { favs, dismissed, dismiss } = useFavs();
  // The fav the form was last filled in from, and when, so picking the same
  // one again fills it in afresh.
  const [picked, setPicked] = useState<{ fav: Fav; at: number } | null>(null);
  const [favSheet, setFavSheet] = useState<FavSheetTarget | null>(null);
  const shownFavs = useMemo(() => favsForNow(favs, entries), [favs, entries]);
  const suggestion = useMemo(() => suggestedFav(favs, entries, dismissed), [favs, entries, dismissed]);

  // The fav a coffee as filled in already is, by what it is and how it is served.
  const favOf = (draft: EntryDraft) => {
    const key = recipeKey(recipeFromDraft(draft, draft.name));
    return favs.find((fav) => recipeKey(fav) === key);
  };

  // Held, a fav offers to be logged there and then, or to be changed.
  const holdFav = (fav: Fav) =>
    showAlert(fav.title, recipeLine(fav) || undefined, [
      {
        text: t('favs.logNowShort'),
        // Logged without the form, so it takes where the phone is itself.
        onPress: async () => save({ ...draftFromFav(fav, profile.preferredCurrency), place: await currentPlace() }),
      },
      { text: t('favs.edit'), onPress: () => setFavSheet({ kind: 'edit', fav }) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);

  const pickFav = (fav: Fav) => {
    const fill = () => {
      setPicked({ fav, at: Date.now() });
      setFormKey((key) => key + 1);
    };
    if (!isLogDraftDirty()) {
      fill();
      return;
    }
    showAlert(t('quickLog.replace.title'), t('quickLog.replace.body'), [
      { text: t('common.discard.keep'), style: 'cancel' },
      { text: t('quickLog.replace.confirm'), style: 'destructive', onPress: fill },
    ]);
  };

  // A start that was walked away from untouched is spent too. Otherwise the
  // next coffee logged here would quietly carry its day.
  useFocusEffect(
    useCallback(
      () => () => {
        if (!at || isLogDraftDirty()) return;
        setSpent(at);
        setFormKey((key) => key + 1);
      },
      [at],
    ),
  );

  let initialValues = emptyDraft(profile.preferredCurrency);
  if (started && drink) initialValues = draftOf(drink, profile.preferredCurrency);
  if (started && day) initialValues = onDay(initialValues, day);
  if (started && name) initialValues = { ...initialValues, name, cafe: cafe ?? '' };
  if (picked) initialValues = draftFromFav(picked.fav, profile.preferredCurrency);

  const save = async (draft: EntryDraft) => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const before = computeStreak(entries);
      // The form fills the pin in only once the app may use the location, so
      // on a fresh install the first coffee had now asks for it here.
      if (draft.place === null && isHappeningNow(draft.consumedAt) && (await locationUnasked())) {
        if (await askForLocation()) draft = { ...draft, place: await currentPlace() };
      }
      const created = await add(draft);
      successFeedback();
      const after = [created, ...entries];
      const line = celebrationLine(before, after);
      // The first of its kind gets its album card instead.
      const album = buildAlbum(after);
      const card = album.find((slot) => slot.latest?.id === created.id && slot.count === 1);
      if (card) {
        revealNewCard({
          drink: card.value,
          name: card.name,
          number: card.number,
          collected: collectedCount(album),
          total: album.length,
          line,
        });
      } else {
        celebrate({ drink: created.type, title: t('celebrate.logged'), line });
      }
      setSpent(at ?? null);
      setPicked(null);
      setFormKey((key) => key + 1);
      // The saved coffee is shown as it now stands in the journal, which a
      // backdated one would not be at the top of the home tab. Home goes
      // underneath, so that is where the way back leads.
      router.navigate('/');
      router.push({ pathname: '/entry/[id]', params: { id: created.id } });
      // The coffee just saved is not in `entries` yet, hence the one added.
      askForReviewAfterSaving(entries.length + 1);
    } catch {
      setError(t('entry.saveError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    // The form's tan header runs up behind the status bar.
    <Screen padded={false} edges={[]}>
      <EntryForm
        key={`${formKey}:${at ?? ''}:${picked?.at ?? ''}`}
        typeLead={
          <FavChips
            favs={shownFavs}
            pickedId={picked?.fav.id ?? null}
            suggestion={suggestion}
            onPick={pickFav}
            onHold={holdFav}
            onKeepSuggestion={(recipe) => setFavSheet({ kind: 'new', recipe })}
            onDismissSuggestion={dismiss}
          />
        }
        isFav={(draft) => favOf(draft) !== undefined}
        onKeepAsFav={(draft) => {
          // The star on a coffee that is a fav already opens that fav.
          const kept = favOf(draft);
          setFavSheet(
            kept
              ? { kind: 'edit', fav: kept }
              : { kind: 'new', recipe: recipeFromDraft(draft, draft.name), replaces: picked?.fav ?? null },
          );
        }}
        heroTitle={t('entry.newTitle')}
        initialValues={initialValues}
        submitLabel={t('entry.save')}
        onSubmit={save}
        submitting={submitting}
        error={error}
        aboveTabBar
        onDirtyChange={setLogDraftDirty}
      />
      <FavSheet target={favSheet} onClose={() => setFavSheet(null)} />
    </Screen>
  );
}
