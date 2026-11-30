import type { ReactNode, Ref } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { CupMark } from '@/components/ui';
import { StickerImage } from '@/features/entries/StickerReveal';
import { useSticker } from '@/features/entries/sticker';
import type { Entry } from '@/features/entries/types';
import { coffeeLabel } from '@/features/profile/favoriteCoffee';
import { clockTime } from '@/features/stats/insights';
import { formatCurrency, formatDate, formatNumber, t, upper } from '@/i18n';
import { fonts, palette } from '@/theme';

import { barcodeBars, type Receipt } from './receipt';

export const receiptLooks = ['latte', 'espresso', 'matcha'] as const;
export type ReceiptLook = (typeof receiptLooks)[number];

// Drawn in a 360 x 640 space (9:16, the story format) and scaled to the
// width it is shown at, so the export matches the preview.
const BASE_WIDTH = 360;
export const RECEIPT_RATIO = 9 / 16;

const looks: Record<ReceiptLook, { background: string; grain: string; tape: string; tapeText: string }> = {
  latte: { background: palette.latte, grain: palette.espresso, tape: palette.softWhite, tapeText: palette.espresso },
  espresso: { background: '#3A2820', grain: '#000000', tape: palette.latte, tapeText: palette.espresso },
  matcha: { background: '#8FA36B', grain: '#26301A', tape: '#F1EBD6', tapeText: '#3B4826' },
};

// Thermal paper: off-white, with a faint grey cast.
const PAPER = '#F7F5F0';
const INK = '#2B2724';
const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

// A fixed scatter of specks, so the background reads as printed card.
const grain = Array.from({ length: 140 }, (_, index) => {
  const a = Math.sin(index * 12.9898) * 43758.5453;
  const b = Math.sin(index * 78.233) * 12543.1234;
  return { x: (a - Math.floor(a)) * BASE_WIDTH, y: (b - Math.floor(b)) * 640, r: 0.6 + ((a * 7) % 1) * 0.9 };
});

// The torn edge of the roll: teeth along the top or bottom.
function Teeth({ width, u, flip }: { width: number; u: number; flip?: boolean }) {
  const tooth = 9 * u;
  const height = 6 * u;
  const count = Math.ceil(width / tooth);
  let d = `M0,${flip ? 0 : height}`;
  for (let index = 0; index < count; index++) {
    const x = index * tooth;
    d += ` L${x + tooth / 2},${flip ? height : 0} L${x + tooth},${flip ? 0 : height}`;
  }
  d += flip ? ` L${width},0 Z` : ` L${width},${height} Z`;
  return (
    <Svg width={width} height={height}>
      <Path d={d} fill={PAPER} />
    </Svg>
  );
}

function Mono({
  children,
  u,
  size = 9.5,
  strong,
  align,
  lines,
  flex,
}: {
  children: ReactNode;
  u: number;
  size?: number;
  strong?: boolean;
  align?: 'left' | 'right' | 'center';
  lines?: number;
  flex?: boolean;
}) {
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={lines}
      style={{
        fontFamily: MONO,
        fontWeight: strong ? '700' : '400',
        fontSize: size * u,
        lineHeight: size * 1.45 * u,
        color: INK,
        textAlign: align,
        flex: flex ? 1 : undefined,
        letterSpacing: 0.2 * u,
      }}
    >
      {children}
    </Text>
  );
}

function Rule({ u, double }: { u: number; double?: boolean }) {
  return (
    <View style={{ marginVertical: 6 * u, gap: 2 * u }}>
      <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: INK, opacity: 0.55 }} />
      {double ? <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: INK, opacity: 0.55 }} /> : null}
    </View>
  );
}

function Row({ u, label, value }: { u: number; label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Mono u={u}>{label}</Mono>
      <Mono u={u} align="right" flex lines={1}>
        {value}
      </Mono>
    </View>
  );
}

// One sticker laid on the card at an angle, with its white edge; the
// drawing of the drink where the coffee has no photo.
function Sticker({
  entry,
  drink,
  size,
  style,
}: {
  entry: Entry | undefined;
  drink: string | undefined;
  size: number;
  style: object;
}) {
  const cut = useSticker(entry?.photoUrl ?? null, entry?.photoPath ?? null);
  if (!cut && !drink && !entry) return null;
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size }, style]}>
      {cut ? (
        <StickerImage uri={cut} edge />
      ) : (
        <View style={styles.drawn}>
          <CupMark drink={drink ?? entry?.type ?? null} size={size * 0.8} />
        </View>
      )}
    </View>
  );
}

// A tag stuck below the paper, like a price sticker on a pastry bag.
function Tag({ u, text, color }: { u: number; text: string; color: string }) {
  return (
    <View
      style={{
        position: 'absolute',
        left: 138 * u,
        top: 566 * u,
        paddingHorizontal: 10 * u,
        paddingVertical: 6 * u,
        borderRadius: 4 * u,
        backgroundColor: color,
        transform: [{ rotate: '-9deg' }],
      }}
    >
      <Text
        allowFontScaling={false}
        style={{ fontFamily: fonts.sansBold, fontSize: 15 * u, letterSpacing: -0.2 * u, color: INK, lineHeight: 18 * u }}
      >
        {text}
      </Text>
    </View>
  );
}

type ReceiptCardProps = {
  receipt: Receipt;
  look: ReceiptLook;
  width: number;
  // What the receipt is made out to: the user's first name or username.
  holder: string;
  username: string | null;
  ref?: Ref<View>;
};

export function ReceiptCard({ receipt, look, width, holder, username, ref }: ReceiptCardProps) {
  const u = width / BASE_WIDTH;
  const style = looks[look];
  const paperWidth = 238 * u;
  const last = new Date(receipt.range.end.getTime() - 1);
  const dates =
    receipt.period === 'week'
      ? `${formatDate(receipt.range.start, 'short')} – ${formatDate(last, 'short')}`
      : formatDate(receipt.range.start, 'month');
  const bars = barcodeBars(`${username ?? holder}:${receipt.range.start.toISOString()}:${receipt.count}`);
  const personality = t(`stats.personality.${receipt.personality}.name`);

  return (
    <View
      ref={ref}
      collapsable={false}
      style={{ width, height: width / RECEIPT_RATIO, backgroundColor: style.background, overflow: 'hidden' }}
    >
      <Svg width={width} height={width / RECEIPT_RATIO} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="light" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.12} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.14} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={width / RECEIPT_RATIO} fill="url(#light)" />
        {grain.map((speck, index) => (
          <Circle key={index} cx={speck.x * u} cy={speck.y * u} r={speck.r * u} fill={style.grain} opacity={0.12} />
        ))}
      </Svg>

      {/* Stickers behind the paper, peeking out from under it. */}
      <Sticker
        entry={receipt.stickers[1]}
        drink={receipt.drinks[1]}
        size={118 * u}
        style={{ left: 8 * u, top: 70 * u, transform: [{ rotate: '-12deg' }] }}
      />

      <View
        style={{
          position: 'absolute',
          top: 58 * u,
          left: (width - paperWidth) / 2,
          width: paperWidth,
          transform: [{ rotate: '-2deg' }],
        }}
      >
        {/* A soft shadow drawn as a shape, so it survives the export. */}
        <View
          style={{
            position: 'absolute',
            top: 10 * u,
            left: 6 * u,
            right: -6 * u,
            bottom: -10 * u,
            backgroundColor: '#000000',
            opacity: 0.16,
            borderRadius: 2 * u,
          }}
        />
        <Teeth width={paperWidth} u={u} />
        <View style={{ backgroundColor: PAPER, paddingHorizontal: 16 * u, paddingVertical: 10 * u }}>
          <Text
            allowFontScaling={false}
            style={{
              fontFamily: fonts.sansBold,
              fontSize: 30 * u,
              lineHeight: 34 * u,
              letterSpacing: -1 * u,
              color: INK,
              textAlign: 'center',
            }}
          >
            {t('receipt.brand')}
          </Text>
          <Mono u={u} align="center">
            {t(`receipt.kind.${receipt.period}`)}
          </Mono>
          <View style={{ height: 8 * u }} />
          <Mono u={u} lines={1}>
            {t('receipt.order', { number: String(receipt.order).padStart(4, '0'), name: upper(holder) })}
          </Mono>
          <Mono u={u} lines={1}>
            {upper(dates)}
          </Mono>
          <Rule u={u} />
          <View style={styles.row}>
            <Mono u={u}>{t('receipt.qty')}</Mono>
            <Mono u={u} flex>
              {'  '}
              {t('receipt.item')}
            </Mono>
            <Mono u={u}>{t('receipt.mg')}</Mono>
          </View>
          <Rule u={u} />
          {receipt.lines.length === 0 ? (
            <Mono u={u} align="center">
              {t('receipt.empty')}
            </Mono>
          ) : (
            receipt.lines.map((line) => (
              <View key={line.key} style={styles.row}>
                <Mono u={u}>{String(line.qty).padStart(2, '0')}</Mono>
                <Mono u={u} flex lines={2}>
                  {'  '}
                  {upper(coffeeLabel(line.name))}
                </Mono>
                <Mono u={u}>{formatNumber(line.mg)}</Mono>
              </View>
            ))
          )}
          {receipt.more > 0 ? (
            <Mono u={u}>{t('receipt.more', { count: formatNumber(receipt.more) })}</Mono>
          ) : null}
          <Rule u={u} />
          <Row u={u} label={t('receipt.count')} value={formatNumber(receipt.count)} />
          <Row u={u} label={t('receipt.caffeine')} value={`${formatNumber(receipt.caffeine)}MG`} />
          {receipt.spent ? (
            <Row u={u} label={t('receipt.spent')} value={formatCurrency(receipt.spent.total, receipt.spent.currency)} />
          ) : null}
          <Row u={u} label={t('receipt.days')} value={`${receipt.days}/${receipt.daysInPeriod}`} />
          {receipt.hour !== null ? <Row u={u} label={t('receipt.hour')} value={upper(clockTime(receipt.hour))} /> : null}
          {receipt.topCafe ? <Row u={u} label={t('receipt.cafe')} value={upper(receipt.topCafe)} /> : null}
          <Rule u={u} double />
          <Mono u={u} lines={1}>
            {t('receipt.card', { year: String(receipt.range.start.getFullYear()) })}
          </Mono>
          <Mono u={u} lines={1}>
            {t('receipt.holder', { name: upper(username ? `@${username}` : holder) })}
          </Mono>
          <Mono u={u} lines={1}>
            {t('receipt.type', { name: upper(personality) })}
          </Mono>
          <View style={{ height: 10 * u }} />
          <Mono u={u} align="center" strong>
            {t('receipt.thanks')}
          </Mono>
          <View style={[styles.barcode, { height: 34 * u, marginTop: 8 * u }]}>
            {bars.map((bar, index) => (
              <View
                key={index}
                style={{ width: bar * 1.1 * u, height: '100%', backgroundColor: index % 2 === 0 ? INK : 'transparent' }}
              />
            ))}
          </View>
          <Mono u={u} align="center" size={8}>
            {t('receipt.footer')}
          </Mono>
        </View>
        <Teeth width={paperWidth} u={u} flip />

        {/* A strip of tape over the top corner with the personality on it. */}
        <View
          style={{
            position: 'absolute',
            top: -6 * u,
            left: -14 * u,
            paddingHorizontal: 10 * u,
            paddingVertical: 4 * u,
            backgroundColor: style.tape,
            opacity: 0.94,
            transform: [{ rotate: '-6deg' }],
          }}
        >
          <Text
            allowFontScaling={false}
            style={{ fontFamily: MONO, fontSize: 9 * u, letterSpacing: 2.4 * u, color: style.tapeText, fontWeight: '700' }}
          >
            {upper(personality)}
          </Text>
        </View>
      </View>

      {/* Stickers over the paper, overlapping its edges. */}
      <Sticker
        entry={receipt.stickers[0]}
        drink={receipt.drinks[0]}
        size={138 * u}
        style={{ right: -10 * u, top: 4 * u, transform: [{ rotate: '11deg' }] }}
      />
      <Sticker
        entry={receipt.stickers[2]}
        drink={receipt.drinks[2]}
        size={126 * u}
        style={{ left: -10 * u, bottom: 8 * u, transform: [{ rotate: '-8deg' }] }}
      />
      <Sticker
        entry={receipt.stickers[3]}
        drink={receipt.drinks[3]}
        size={84 * u}
        style={{ right: 14 * u, bottom: 64 * u, transform: [{ rotate: '14deg' }] }}
      />
      {receipt.days >= 2 ? (
        <Tag u={u} text={t('receipt.tag', { count: formatNumber(receipt.days) })} color="#F2C14E" />
      ) : null}
    </View>
  );
}

// A small receipt drawn for buttons that open one.
export function ReceiptGlyph({ size = 28, color = INK, paper = PAPER }: { size?: number; color?: string; paper?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M5 2.5h14v18l-2.33-1.5-2.34 1.5L12 19l-2.33 1.5L7.33 19 5 20.5z" fill={paper} stroke={color} strokeWidth={1.3} strokeLinejoin="round" />
      <Path d="M8 7h8M8 10h8M8 13h5" stroke={color} strokeWidth={1.3} strokeLinecap="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  barcode: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  drawn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
