import { useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Chip, ModalHeader, Screen, Text } from '@/components/ui';
import { useEntries } from '@/features/entries/EntriesProvider';
import { useProfile } from '@/features/profile/ProfileProvider';
import { buildReceipt, type ReceiptPeriod } from '@/features/receipt/receipt';
import { RECEIPT_RATIO, ReceiptCard, receiptLooks, type ReceiptLook } from '@/features/receipt/ReceiptCard';
import { shareCard } from '@/features/share/shareImage';
import { t } from '@/i18n';
import { colors, spacing, themed } from '@/theme';

// A week or month of coffee, printed as a café receipt with its stickers
// round it, to share as a story. Opened from statistics, or from the
// Monday and first-of-the-month notifications on the period just ended.
export default function ReceiptScreen() {
  const params = useLocalSearchParams<{ period?: string; offset?: string }>();
  const period: ReceiptPeriod = params.period === 'month' ? 'month' : 'week';
  const { entries } = useEntries();
  const { profile } = useProfile();
  const insets = useSafeAreaInsets();
  const card = useRef<View>(null);

  const [offset, setOffset] = useState(params.offset === '1' ? 1 : 0);
  const [look, setLook] = useState<ReceiptLook>('latte');
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [sharing, setSharing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const receipt = useMemo(() => buildReceipt(entries, period, offset), [entries, period, offset]);
  const holder = profile.displayName?.trim().split(/\s+/)[0] || profile.username || t('favs.defaultTitleMine');

  const previewWidth = Math.max(
    0,
    Math.floor(Math.min(area.width - spacing.xxxl * 2, (area.height - spacing.lg * 2) * RECEIPT_RATIO)),
  );

  const share = async () => {
    setFailure(null);
    setSharing(true);
    try {
      const shared = await shareCard(card);
      if (!shared) setFailure(t('receipt.unavailable'));
    } catch {
      setFailure(t('receipt.error'));
    }
    setSharing(false);
  };

  return (
    <Screen padded={false} edges={['top']}>
      <ModalHeader title={t('receipt.title')} />

      <View style={styles.periods} accessibilityRole="radiogroup">
        {([0, 1] as const).map((option) => (
          <Chip
            key={option}
            label={t(`receipt.periods.${period}.${option === 0 ? 'current' : 'previous'}`)}
            selected={offset === option}
            onPress={() => setOffset(option)}
          />
        ))}
      </View>

      <View
        style={styles.preview}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setArea({ width, height });
        }}
      >
        {previewWidth > 0 ? (
          <View style={styles.cardShadow}>
            <ReceiptCard
              ref={card}
              receipt={receipt}
              look={look}
              width={previewWidth}
              holder={holder}
              username={profile.username}
            />
          </View>
        ) : null}
      </View>

      <View style={styles.looks} accessibilityRole="radiogroup">
        {receiptLooks.map((option) => (
          <Chip key={option} label={t(`receipt.looks.${option}`)} selected={look === option} onPress={() => setLook(option)} />
        ))}
      </View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        {failure ? (
          <Text variant="small" color="danger" align="center" accessibilityLiveRegion="polite">
            {failure}
          </Text>
        ) : null}
        <Button label={t('receipt.share')} loading={sharing} disabled={receipt.count === 0} onPress={share} />
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  periods: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
  preview: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardShadow: {
    borderRadius: 2,
    backgroundColor: colors.background,
    shadowColor: colors.shadow,
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  looks: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  footer: {
    paddingHorizontal: spacing.screen,
    gap: spacing.sm,
  },
}));
