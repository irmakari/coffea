import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import { CupMark, Text } from '@/components/ui';
import { formatDate, formatNumber, t } from '@/i18n';
import { tapFeedback } from '@/lib/haptics';
import { colors, fonts, radii, spacing, themed } from '@/theme';

import { clockTime, type Bar, type Personality } from './insights';

// A bar with its top corners rounded and its foot square on the baseline.
function barPath(x: number, width: number, top: number, bottom: number) {
  const r = Math.min(4, width / 2, bottom - top);
  return `M${x},${bottom}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${bottom}Z`;
}

const CHART_HEIGHT = 132;
const AXIS = 20;

// The cups of a period as bars, one per day or month. One bar is picked and
// read out above: today's, or the fullest; a tap picks another.
export function RhythmChart({ bars, monthly }: { bars: Bar[]; monthly: boolean }) {
  const [width, setWidth] = useState(0);
  const peak = Math.max(...bars.map((bar) => bar.count), 1);
  const fallback = bars.findIndex((bar) => bar.current && bar.count > 0);
  const [picked, setPicked] = useState<number | null>(null);
  const shown = picked ?? (fallback >= 0 ? fallback : bars.findIndex((bar) => bar.count === peak));
  const bar = bars[shown];

  const gap = bars.length > 20 ? 2 : 6;
  const barWidth = width > 0 ? (width - gap * (bars.length - 1)) / bars.length : 0;
  const plot = CHART_HEIGHT - AXIS;
  // Every day of a week; a few days of a month; every month.
  const labelled = (index: number) => bars.length <= 12 || index % 7 === 0;

  const pick = (x: number) => {
    if (barWidth <= 0) return;
    const index = Math.max(0, Math.min(bars.length - 1, Math.floor(x / (barWidth + gap))));
    if (index !== shown) tapFeedback();
    setPicked(index);
  };

  return (
    <View style={styles.chart}>
      <View style={styles.readout} accessibilityLiveRegion="polite">
        <Text variant="label" color="textSecondary">
          {bar?.detail}
        </Text>
        <Text variant="heading">
          {formatNumber(bar?.count ?? 0)}{' '}
          <Text variant="small" color="textSecondary">
            {bar?.count === 1 ? t('stats.summary.coffees.one') : t('stats.summary.coffees.other')}
          </Text>
        </Text>
      </View>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel={bars.map((item) => t('stats.rhythm.bar', { when: item.detail, count: item.count })).join(', ')}
        accessibilityHint={t('stats.rhythm.tapHint')}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPressIn={(event) => pick(event.nativeEvent.locationX)}
      >
        {width > 0 ? (
          <Svg width={width} height={CHART_HEIGHT}>
            {/* The fullest bar's height, faint, so the scale is there without a grid. */}
            <Line x1={0} x2={width} y1={0.5} y2={0.5} stroke={colors.border} strokeWidth={1} strokeDasharray="2 4" />
            <Line x1={0} x2={width} y1={plot} y2={plot} stroke={colors.borderStrong} strokeWidth={1} />
            {bars.map((item, index) => {
              const x = index * (barWidth + gap);
              const height = item.count === 0 ? 0 : Math.max(4, (item.count / peak) * (plot - 4));
              const active = index === shown;
              return (
                <G key={item.key}>
                  {item.count === 0 ? (
                    <Line x1={x + barWidth / 2} x2={x + barWidth / 2} y1={plot - 3} y2={plot} stroke={colors.border} strokeWidth={2} />
                  ) : (
                    <Path d={barPath(x, barWidth, plot - height, plot)} fill={active ? colors.accent : colors.borderStrong} />
                  )}
                  {labelled(index) || active ? (
                    <SvgText
                      x={x + barWidth / 2}
                      y={CHART_HEIGHT - 4}
                      fontSize={11}
                      fontFamily={active ? fonts.sansStrong : fonts.sans}
                      fill={active ? colors.text : colors.textMuted}
                      textAnchor="middle"
                    >
                      {item.label}
                    </SvgText>
                  ) : null}
                </G>
              );
            })}
          </Svg>
        ) : (
          <View style={{ height: CHART_HEIGHT }} />
        )}
      </Pressable>
      <Text variant="caption" color="textMuted">
        {monthly
          ? t('stats.rhythm.peakMonth', { count: formatNumber(peak) })
          : t('stats.rhythm.peak', { count: formatNumber(peak) })}
      </Text>
    </View>
  );
}

const CLOCK = 248;

// The day as a clock face, midnight at the top: a spoke for each hour, as
// long as the coffees had in it. The middle says when coffee usually is,
// or, once a spoke is tapped, how many were had in that hour.
export function CoffeeClock({ hours, usual }: { hours: number[]; usual: number | null }) {
  const [picked, setPicked] = useState<number | null>(null);
  const most = Math.max(...hours, 1);
  const peak = hours.indexOf(most);
  const c = CLOCK / 2;
  const inner = CLOCK * 0.24;
  // The hour labels sit just inside the edge, and the spokes stop short of them.
  const labelRadius = c - 12;
  const reach = labelRadius - 20 - inner;
  const at = (hour: number, radius: number) => {
    const angle = (hour / 24) * 2 * Math.PI - Math.PI / 2;
    return { x: c + Math.cos(angle) * radius, y: c + Math.sin(angle) * radius };
  };
  const hourLabel = (hour: number) => {
    const date = new Date();
    date.setHours(hour, 0, 0, 0);
    return formatDate(date, 'hour');
  };

  return (
    <View
      style={styles.clock}
      accessible
      accessibilityLabel={t('stats.clock.label', { time: usual === null ? '' : clockTime(usual) })}
    >
      <Svg width={CLOCK} height={CLOCK}>
        <Circle cx={c} cy={c} r={inner - 10} fill={colors.highlight} />
        {hours.map((count, hour) => {
          const from = at(hour + 0.5, inner);
          const to = at(hour + 0.5, inner + (count / most) * reach);
          const active = picked === null ? hour === peak : hour === picked;
          const target = at(hour + 0.5, inner + reach);
          return (
            <G key={hour}>
              {count === 0 ? (
                <Circle cx={from.x} cy={from.y} r={1.5} fill={colors.borderStrong} />
              ) : (
                <Line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={active ? colors.accent : colors.borderStrong}
                  strokeWidth={7}
                  strokeLinecap="round"
                />
              )}
              {/* A wider, invisible spoke, easier to tap than the drawn one. */}
              <Line
                x1={from.x}
                y1={from.y}
                x2={target.x}
                y2={target.y}
                stroke="transparent"
                strokeWidth={18}
                onPress={() => {
                  tapFeedback();
                  setPicked(picked === hour ? null : hour);
                }}
              />
            </G>
          );
        })}
        {[0, 6, 12, 18].map((hour) => {
          const point = at(hour, labelRadius);
          return (
            <SvgText
              key={hour}
              x={point.x}
              y={point.y + 4}
              fontSize={10}
              fontFamily={fonts.sansMedium}
              fill={colors.textMuted}
              // Set inwards at the sides, so a label never runs off the dial.
              textAnchor={hour === 6 ? 'end' : hour === 18 ? 'start' : 'middle'}
            >
              {hourLabel(hour)}
            </SvgText>
          );
        })}
      </Svg>
      <View pointerEvents="none" style={styles.clockCenter}>
        {picked === null ? (
          <>
            <Text variant="caption" color="accentPressed">
              {t('stats.clock.usual')}
            </Text>
            <Text variant="heading">{usual === null ? '–' : clockTime(usual)}</Text>
          </>
        ) : (
          <>
            <Text variant="caption" color="accentPressed">
              {hourLabel(picked)}
            </Text>
            <Text variant="heading">{formatNumber(hours[picked])}</Text>
          </>
        )}
      </View>
    </View>
  );
}

// The personality, on the app's dark board, beside the drink that made it.
export function PersonalityCard({ personality, drink }: { personality: Personality; drink: string | null }) {
  return (
    <View style={styles.personality}>
      <View style={styles.personalityText}>
        <Text variant="eyebrow" style={{ color: colors.boardAccent }}>
          {t('stats.personality.eyebrow')}
        </Text>
        <Text variant="title" style={{ color: colors.boardText }}>
          {t(`stats.personality.${personality}.name`)}
        </Text>
        <Text variant="small" style={{ color: colors.boardMuted }}>
          {t(`stats.personality.${personality}.line`)}
        </Text>
      </View>
      <View pointerEvents="none" style={styles.personalityCup}>
        <CupMark drink={drink} size={96} />
      </View>
    </View>
  );
}

// A few sentences, each on its own line with a bean before it.
export function Insights({ lines }: { lines: string[] }) {
  return (
    <View style={styles.insights}>
      {lines.map((line) => (
        <View key={line} style={styles.insight}>
          <View style={styles.bean} />
          <Text style={styles.insightText}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = themed(() => ({
  chart: {
    gap: spacing.sm,
  },
  readout: {
    gap: 0,
  },
  clock: {
    alignSelf: 'center',
    width: CLOCK,
    height: CLOCK,
  },
  clockCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personality: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.xl,
    borderRadius: radii.frame,
    borderCurve: 'continuous',
    backgroundColor: colors.boardCard,
    overflow: 'hidden',
  },
  personalityText: {
    flex: 1,
    gap: spacing.xs,
    marginRight: 56,
  },
  personalityCup: {
    position: 'absolute',
    right: -18,
    top: '50%',
    marginTop: -48,
  },
  insights: {
    gap: spacing.md,
  },
  insight: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  bean: {
    width: 10,
    height: 14,
    marginTop: 5,
    borderRadius: 6,
    backgroundColor: colors.highlight,
    transform: [{ rotate: '-30deg' }],
  },
  insightText: {
    flex: 1,
  },
}));
