import { Button, Gauge, HStack, Image, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  lineLimit,
  padding,
  shapes,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, createWidget, type LiveActivityEnvironment, type WidgetEnvironment } from 'expo-widgets';

export { addUserInteractionListener } from 'expo-widgets';

// The widgets run apart from the app, in the widget's own runtime: every
// function marked 'widget' is sent there as source. They may not use hooks,
// imports from the app or anything defined at the top of this file, so all
// they need, words included, comes in through their props.

// A coffee tapped on the widget, waiting for the app to log it.
export type QueuedLog = { id: string; at: number };

export type HomeWidgetProps = {
  streak: number;
  today: number;
  last: string;
  // Monday to Sunday, whether each day had a coffee.
  week: boolean[];
  weekLabels: string[];
  todayIndex: number;
  // Up to two favs, a tap from being logged.
  favs: { id: string; title: string }[];
  queued: QueuedLog[];
  // Shown after a fav is tapped, until the app has logged it.
  toast: string;
  words: { today: string; cups: string; streak: string; empty: string; saved: string; open: string };
  url: string;
};

const HomeWidget = (props: HomeWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const espresso = '#2C1E1A';
  const latte = '#D9BBA0';
  const cream = '#F6F1E9';
  const mocha = '#806252';

  const summary = (
    <VStack alignment="leading" spacing={2}>
      <HStack spacing={4}>
        <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(espresso)]}>COFFEA</Text>
        <Spacer />
        {props.streak > 0 ? (
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(espresso)]}>
            {`🔥 ${props.streak}`}
          </Text>
        ) : null}
      </HStack>
      <Spacer />
      <Text modifiers={[font({ size: 44, weight: 'bold', design: 'rounded' }), foregroundStyle(espresso)]}>
        {String(props.today)}
      </Text>
      <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(espresso)]}>
        {props.today === 1 ? props.words.today : props.words.cups}
      </Text>
      <Text modifiers={[font({ size: 11 }), foregroundStyle(mocha), lineLimit(1)]}>
        {props.toast || props.last || props.words.empty}
      </Text>
    </VStack>
  );

  if (environment.widgetFamily === 'systemSmall') {
    return (
      <VStack modifiers={[containerBackground(latte, 'widget'), widgetURL(props.url)]}>{summary}</VStack>
    );
  }

  return (
    <HStack spacing={14} modifiers={[containerBackground(latte, 'widget'), widgetURL(props.url)]}>
      {summary}
      <VStack alignment="leading" spacing={8} modifiers={[frame({ maxWidth: 170 })]}>
        <HStack spacing={5}>
          {props.week.map((had, index) => (
            <VStack key={index} spacing={3}>
              <Image
                systemName={had ? 'cup.and.saucer.fill' : 'circle'}
                size={had ? 13 : 9}
                color={index === props.todayIndex ? espresso : had ? espresso : mocha}
              />
              <Text
                modifiers={[
                  font({ size: 9, weight: index === props.todayIndex ? 'bold' : 'regular' }),
                  foregroundStyle(index === props.todayIndex ? espresso : mocha),
                ]}
              >
                {props.weekLabels[index]}
              </Text>
            </VStack>
          ))}
        </HStack>
        {props.favs.map((fav) => (
          <Button
            key={fav.id}
            target={`fav:${fav.id}`}
            onPress={() => ({
              ...props,
              today: props.today + 1,
              queued: [...props.queued, { id: fav.id, at: Date.now() }],
              toast: `${props.words.saved} ${fav.title}`,
            })}
          >
            <HStack
              spacing={6}
              modifiers={[
                padding({ horizontal: 10, vertical: 7 }),
                frame({ maxWidth: 170, alignment: 'leading' }),
                background(espresso, shapes.capsule()),
              ]}
            >
              <Image systemName="plus" size={11} color={cream} />
              <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(cream), lineLimit(1)]}>
                {fav.title}
              </Text>
            </HStack>
          </Button>
        ))}
        {props.favs.length === 0 ? (
          <Text modifiers={[font({ size: 11 }), foregroundStyle(mocha)]}>{props.words.open}</Text>
        ) : null}
      </VStack>
    </HStack>
  );
};

export const homeWidget = createWidget('CoffeaWidget', HomeWidget);

export type LockWidgetProps = {
  today: number;
  caffeine: number;
  clear: string;
  words: { mg: string; today: string; clear: string; none: string };
  url: string;
};

const LockWidget = (props: LockWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  if (environment.widgetFamily === 'accessoryCircular') {
    return (
      <Gauge
        value={Math.min(props.caffeine, 400)}
        min={0}
        max={400}
        modifiers={[gaugeStyle('circular'), widgetURL(props.url)]}
        currentValueLabel={<Text modifiers={[font({ size: 13, weight: 'bold' })]}>{String(props.caffeine)}</Text>}
      >
        <Image systemName="cup.and.saucer.fill" size={10} />
      </Gauge>
    );
  }
  if (environment.widgetFamily === 'accessoryInline') {
    return <Text modifiers={[widgetURL(props.url)]}>{`☕ ${props.today} · ${props.caffeine} ${props.words.mg}`}</Text>;
  }
  return (
    <VStack alignment="leading" spacing={1} modifiers={[widgetURL(props.url)]}>
      <Text modifiers={[font({ size: 13, weight: 'semibold' })]}>{`☕ ${props.today} ${props.words.today}`}</Text>
      <Text modifiers={[font({ size: 13 })]}>{`${props.caffeine} ${props.words.mg}`}</Text>
      <Text modifiers={[font({ size: 12 }), lineLimit(1)]}>
        {props.clear ? `${props.words.clear} ${props.clear}` : props.words.none}
      </Text>
    </VStack>
  );
};

export const lockWidget = createWidget('CoffeaLock', LockWidget);

export type CaffeineActivityProps = {
  caffeine: number;
  clear: string;
  coffee: string;
  asOf: string;
  words: { caffeine: string; mg: string; clear: string; none: string; asOf: string };
};

const CaffeineActivity = (props: CaffeineActivityProps, environment: LiveActivityEnvironment) => {
  'widget';
  const latte = environment.isLuminanceReduced ? '#FFFFFF' : '#D9BBA0';
  const cream = '#FFFCF8';
  const muted = '#B8A18D';
  return {
    banner: (
      <HStack spacing={14} modifiers={[padding({ all: 16 }), activityBackgroundTint('#2C1E1A')]}>
        <Image systemName="cup.and.saucer.fill" size={28} color={latte} />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ size: 12, weight: 'medium' }), foregroundStyle(muted)]}>
            {`${props.words.caffeine} · ${props.coffee}`}
          </Text>
          <Text modifiers={[font({ size: 26, weight: 'bold', design: 'rounded' }), foregroundStyle(cream)]}>
            {`${props.caffeine} ${props.words.mg}`}
          </Text>
          <Text modifiers={[font({ size: 11 }), foregroundStyle(muted)]}>{`${props.words.asOf} ${props.asOf}`}</Text>
        </VStack>
        <Spacer />
        <VStack alignment="trailing" spacing={2}>
          <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(muted)]}>
            {props.clear ? props.words.clear : ''}
          </Text>
          <Text modifiers={[font({ size: 18, weight: 'semibold' }), foregroundStyle(latte)]}>
            {props.clear || props.words.none}
          </Text>
        </VStack>
      </HStack>
    ),
    compactLeading: <Image systemName="cup.and.saucer.fill" color={latte} />,
    compactTrailing: <Text modifiers={[foregroundStyle(latte)]}>{`${props.caffeine}${props.words.mg}`}</Text>,
    minimal: <Image systemName="cup.and.saucer.fill" color={latte} />,
    expandedLeading: (
      <VStack alignment="leading" modifiers={[padding({ leading: 8 })]}>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>{props.words.caffeine}</Text>
        <Text modifiers={[font({ size: 22, weight: 'bold', design: 'rounded' }), foregroundStyle(cream)]}>
          {`${props.caffeine} ${props.words.mg}`}
        </Text>
      </VStack>
    ),
    expandedTrailing: (
      <VStack alignment="trailing" modifiers={[padding({ trailing: 8 })]}>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>{props.words.clear}</Text>
        <Text modifiers={[font({ size: 18, weight: 'semibold' }), foregroundStyle(latte)]}>
          {props.clear || props.words.none}
        </Text>
      </VStack>
    ),
    expandedBottom: (
      <ZStack modifiers={[padding({ horizontal: 8, bottom: 6 })]}>
        <Gauge value={Math.min(props.caffeine, 400)} min={0} max={400} modifiers={[gaugeStyle('linearCapacity')]} />
      </ZStack>
    ),
  };
};

export const caffeineActivity = createLiveActivity('CaffeineActivity', CaffeineActivity);
