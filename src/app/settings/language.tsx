import { Pressable, View } from 'react-native';

import { Icon, PageHeader, Screen, Text } from '@/components/ui';
import { languageNames, languages, setLanguage, t, useLanguage } from '@/i18n';
import { colors, sizes, spacing, themed } from '@/theme';

export default function LanguageScreen() {
  const language = useLanguage();

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <PageHeader padded={false} title={t('settings.language.title')} subtitle={t('settings.language.body')} />

      <View style={styles.rows}>
        {languageNames.map((name) => {
          const selected = language === name;
          return (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setLanguage(name)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              {/* Each language under its own name, so it can be found from any other. */}
              <Text variant={selected ? 'bodyStrong' : 'body'} style={styles.rowText}>
                {languages[name].name}
              </Text>
              {selected ? <Icon name="check" size={20} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  rows: {
    marginTop: spacing.xxl,
    borderTopWidth: sizes.hairline,
    borderTopColor: colors.border,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderBottomWidth: sizes.hairline,
    borderBottomColor: colors.border,
  },
  rowText: {
    flex: 1,
  },
  pressed: {
    opacity: 0.6,
  },
}));
