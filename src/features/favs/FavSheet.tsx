import { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlertHost, Button, CupMark, Text, TextField, showAlert } from '@/components/ui';
import { coffeeLabel } from '@/features/profile/favoriteCoffee';
import { useProfile } from '@/features/profile/ProfileProvider';
import { t } from '@/i18n';
import { successFeedback } from '@/lib/haptics';
import { colors, contentColumn, radii, sizes, spacing, themed } from '@/theme';

import { defaultFavTitle, recipeLine, type Fav, type Recipe } from './favs';
import { useFavs } from './FavsProvider';

// What the sheet was opened for: keeping a coffee as a new fav, perhaps in
// place of the fav it was filled in from, or renaming or deleting one.
export type FavSheetTarget =
  | { kind: 'new'; recipe: Recipe; replaces?: Fav | null }
  | { kind: 'edit'; fav: Fav };

export function FavSheet({ target, onClose }: { target: FavSheetTarget | null; onClose: () => void }) {
  // Mounted with the sheet, so each opening starts from its own coffee.
  return target ? <Sheet target={target} onClose={onClose} /> : null;
}

function Sheet({ target, onClose }: { target: FavSheetTarget; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();
  const { favs, add, update, remove } = useFavs();
  const recipe = target.kind === 'edit' ? target.fav : target.recipe;
  const [title, setTitle] = useState(() =>
    target.kind === 'edit'
      ? target.fav.title
      : defaultFavTitle(
          profile.displayName,
          favs.map((fav) => fav.title),
        ),
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const line = recipeLine(recipe);
  const replaces = target.kind === 'new' ? target.replaces : null;
  const full = target.kind === 'new' && favs.length >= 12;

  const run = async (work: () => Promise<unknown>) => {
    setFailure(null);
    setBusy(true);
    try {
      await work();
      successFeedback();
      onClose();
    } catch {
      setFailure(t('favs.sheet.error'));
      setBusy(false);
    }
  };

  const save = () =>
    run(() => (target.kind === 'edit' ? update(target.fav.id, title, target.fav) : add(title, recipe)));

  const askToDelete = (fav: Fav) =>
    showAlert(t('favs.sheet.deleteTitle', { title: fav.title }), t('favs.sheet.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('favs.sheet.delete'), style: 'destructive', onPress: () => run(() => remove(fav.id)) },
    ]);

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.root, Platform.OS === 'android' && { paddingTop: insets.top }]}>
        <ScrollView
          contentContainerStyle={[contentColumn, styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text variant="title" accessibilityRole="header" numberOfLines={1} style={styles.flex}>
              {target.kind === 'edit' ? t('favs.sheet.editTitle') : t('favs.sheet.newTitle')}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              hitSlop={spacing.sm}
              style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
            >
              <Text variant="label">{t('common.cancel')}</Text>
            </Pressable>
          </View>

          {/* The card as the log will show it. */}
          <View style={styles.preview}>
            <CupMark drink={recipe.type ?? recipe.name} size={84} />
            <View style={styles.flex}>
              <Text variant="heading" numberOfLines={1}>
                {title.trim() || t('favs.sheet.untitled')}
              </Text>
              <Text variant="small" color="heroTextSecondary" numberOfLines={2}>
                {[recipe.type ? coffeeLabel(recipe.type) : recipe.name, line].filter(Boolean).join(' · ')}
              </Text>
              {recipe.cafe ? (
                <Text variant="caption" color="heroTextSecondary" numberOfLines={1}>
                  {recipe.cafe}
                </Text>
              ) : null}
            </View>
          </View>

          <TextField
            label={t('favs.sheet.nameLabel')}
            placeholder={t('favs.sheet.namePlaceholder')}
            value={title}
            onChangeText={setTitle}
            autoCapitalize="words"
            returnKeyType="done"
            maxLength={40}
            autoFocus={target.kind === 'new'}
          />

          <Text variant="caption" color="textMuted">
            {t('favs.sheet.privacy')}
          </Text>

          {failure ? (
            <Text variant="small" color="danger" align="center" accessibilityLiveRegion="polite">
              {failure}
            </Text>
          ) : null}
          {full ? (
            <Text variant="small" color="textSecondary" align="center">
              {t('favs.sheet.full')}
            </Text>
          ) : null}

          <View style={styles.actions}>
            <Button
              label={target.kind === 'edit' ? t('favs.sheet.save') : t('favs.sheet.keep')}
              disabled={title.trim() === '' || busy || full}
              loading={busy}
              onPress={save}
            />
            {replaces ? (
              <Button
                variant="secondary"
                label={t('favs.sheet.replace', { title: replaces.title })}
                disabled={busy}
                onPress={() => run(() => update(replaces.id, replaces.title, recipe))}
              />
            ) : null}
            {target.kind === 'edit' ? (
              <Button
                variant="quiet"
                label={t('favs.sheet.delete')}
                disabled={busy}
                onPress={() => askToDelete(target.fav)}
              />
            ) : null}
          </View>
        </ScrollView>
      </View>
      {/* The delete question, shown over this sheet rather than under it. */}
      <AlertHost />
    </Modal>
  );
}

const styles = themed(() => ({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.xl,
    gap: spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  flex: {
    flex: 1,
    gap: spacing.xs,
  },
  close: {
    height: sizes.chip,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closePressed: {
    opacity: 0.7,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radii.frame,
    borderCurve: 'continuous',
    backgroundColor: colors.hero,
  },
  actions: {
    gap: spacing.sm,
  },
}));
