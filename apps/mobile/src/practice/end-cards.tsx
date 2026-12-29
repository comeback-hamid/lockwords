import { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { GardenPlay, PLANTING, WATERING, WATERING_HOLD_MS, WATERING_SPEED } from '@/garden/garden-play';
import { WordPlant } from '@/garden/word-plant';
import { useT } from '@/i18n';
import { Kai, kaiSizeFor } from '@/kai/kai';
import type { EndWord } from '@/practice/end-words';
import { DayOneCard } from '@/review/day-one-card';
import type { SessionEnd } from '@/review/round-store';
import { Flame } from '@/review/round-top';
import { useSwipe } from '@/review/use-swipe';
import { TAPE, WashiTape } from '@/review/washi-tape';
import { card as cardTokens, colors, lift, radius, space, type } from '@/theme/theme';

import { type ChipBox, fitChips } from './chip-fit';
import { CHIPS_MAX, endCardsOf, type EndCardKind } from './end-card-kinds';

export { CHIPS_MAX, endCardsOf, type EndCardKind } from './end-card-kinds';

const KAI = kaiSizeFor(160);
const BIG_PLANT = 128; // Figma E1, E2: the big picture on top of the card
const CHIP_PLANT = 24;
const CHIP_HEIGHT = 36;
const TAPE_MIDDLE = 11;
const COUNT_MS = 700; // the streak number waits this long, then counts up by one
const animate = process.env.NODE_ENV !== 'test'; // Jest sees the end state at once


// b20-practice-minutes (specs/review/mobile, "Celebration card", "Planted words card", "Watered words card"): the end
// cards after the goal, in the place and frame of a word card (washi tape, "Swipe to continue" under it, no Undo). A
// swipe in any direction or a tap goes on (`onNext`). Pictures and moves come only from the 2.2 garden and Kai
// (`WordPlant`, Kai `celebrate` / `cheer`); nothing from PR #358. The confetti is the round screen's.
// The very first goal is the Day 1 card, with the promise line.
export function EndCard({ end, onNext }: { end: SessionEnd; onNext(): void }) {
  const t = useT();
  const kind = endCardsOf(end)[end.card] ?? 'celebrate';
  if (kind === 'celebrate' && end.dayOne) return <DayOneCard testID="end-card" line={t('review.end.line', { minutes: end.minutes })} onGoOn={onNext} />;
  return <SwipeCard key={kind} kind={kind} end={end} onNext={onNext} />;
}

function SwipeCard({ kind, end, onNext }: { kind: EndCardKind; end: SessionEnd; onNext(): void }) {
  const t = useT();
  const lead = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const { pan, cardStyle } = useSwipe({ enabled: true, lead, onSwipe: () => (timer.current = setTimeout(onNext, cardTokens.flyMs)) });
  const words = kind === 'planted' ? end.planted : end.watered;
  const title =
    kind === 'planted'
      ? t('review.end.planted', { count: words.length })
      : kind === 'watered'
        ? t('review.end.watered', { count: words.length })
        : end.extra
          ? t('review.end.moreTitle', { minutes: end.minutes })
          : t('review.end.title');
  return (
    <>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.card, cardStyle]}>
          <Pressable testID="end-card" accessibilityRole="button" accessibilityLabel={`${title}. ${t('review.end.goOn')}`} onPress={onNext} style={styles.inner}>
            {kind === 'celebrate' ? (
              <Celebrate end={end} title={title} />
            ) : (
              // Figma E1 (6150:3550), E2 (6150:3759): from the top of the card, whatever the number of words.
              <View testID="end-words" style={styles.words}>
                {kind === 'planted' ? (
                  <GardenPlay testID="end-big-planted" clips={PLANTING} size={BIG_PLANT} />
                ) : (
                  // Water once, then the seed grows up to the flower, 1.5x, a short hold, and again (garden-play.tsx).
                  <GardenPlay testID="end-big-watered" clips={WATERING} speed={WATERING_SPEED} holdMs={WATERING_HOLD_MS} loop size={BIG_PLANT} />
                )}
                <Text accessibilityRole="header" style={[type.handTitle, styles.green, styles.center, styles.hand]}>
                  {title}
                </Text>
                <Text testID="end-line" style={[type.body, styles.text2, styles.center, styles.line]}>
                  {kind === 'planted' ? t('review.end.plantedLine', { count: words.length }) : t('review.end.wateredLine', { count: words.length })}
                </Text>
                <Chips words={words} />
              </View>
            )}
          </Pressable>
          <WashiTape testID="end-tape" style={styles.tape} />
        </Animated.View>
      </GestureDetector>
      <Text style={[type.small, styles.swipe]}>{t('review.roundCard.swipe')}</Text>
    </>
  );
}

// The word chips (Hamid, 2026-12-14: "Never let the words overflow"): at most CHIPS_MAX, and only as many as fit in
// the room under the line, then one chip "+N more". A hidden copy of the chips (no plant films, not read by screen
// readers) is measured; until it is, the first CHIPS_MAX show, cut by the list's edge, never pushed off the card.
function Chips({ words }: { words: readonly EndWord[] }) {
  const t = useT();
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const [sizes, setSizes] = useState<Record<string, ChipBox>>({});
  const probe = words.slice(0, CHIPS_MAX);
  const keep = (key: string) => (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSizes((was) => (was[key]?.width === width && was[key]?.height === height ? was : { ...was, [key]: { width, height } }));
  };
  const chips = probe.map((w) => sizes[w.id]);
  const moreBox = sizes.more;
  const measured = area && moreBox && chips.every(Boolean);
  const shown = measured ? fitChips({ chips: chips as ChipBox[], more: () => moreBox, area, gap: space[8], max: CHIPS_MAX }) : Math.min(words.length, CHIPS_MAX);
  // Measured with the most words that can be left out: the widest label ("+19 more" for 20 words).
  const sample = Math.max(1, words.length - 1);
  return (
    <View
      testID="end-list"
      style={styles.list}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setArea((was) => (was?.width === width && was?.height === height ? was : { width, height }));
      }}
    >
      <View style={styles.chips}>
        {words.slice(0, shown).map((w) => (
          <Chip key={w.id} word={w} />
        ))}
        {words.length > shown ? <MoreChip testID="end-more" label={t('review.end.more', { count: words.length - shown })} /> : null}
      </View>
      {words.length > 1 ? (
        <View style={styles.probe} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {probe.map((w) => (
            <View key={w.id} testID={`end-measure-${w.id}`} style={styles.probeItem} onLayout={keep(w.id)}>
              <View style={styles.chip}>
                <View style={styles.probePlant} />
                <LangText style={[type.calloutMedium, styles.ink, styles.chipWord]}>{w.word}</LangText>
              </View>
            </View>
          ))}
          <View testID="end-measure-more" style={styles.probeItem} onLayout={keep('more')}>
            <MoreChip label={t('review.end.more', { count: sample })} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function MoreChip({ label, testID }: { label: string; testID?: string }) {
  return (
    <View testID={testID} style={[styles.chip, styles.moreChip]}>
      <Text style={[type.calloutMedium, styles.text2]}>{label}</Text>
    </View>
  );
}

// One word: its own small plant (the stage the server saved, with its one event), then the word.
function Chip({ word }: { word: EndWord }) {
  return (
    <View testID={`end-word-${word.id}`} style={styles.chip}>
      <WordPlant testID={`end-plant-${word.id}`} stage={word.after.stage} known={word.after.known} event={word.event ?? undefined} size={CHIP_PLANT} />
      <LangText style={[type.calloutMedium, styles.ink, styles.chipWord]}>{word.word}</LangText>
    </View>
  );
}

// Card a: Kai, the title, the promise line and the streak. On the day's first goal the number counts up by one.
function Celebrate({ end, title }: { end: SessionEnd; title: string }) {
  const t = useT();
  const still = useReduceMotion() || !animate;
  const from = end.streakFrom;
  const [days, setDays] = useState(still || from == null ? end.streakDays : from);
  useEffect(() => {
    if (still || from == null) return;
    const count = setTimeout(() => setDays(end.streakDays), COUNT_MS);
    return () => clearTimeout(count);
  }, [still, from, end.streakDays]);
  return (
    <>
      <Kai state={end.extra ? 'cheer' : 'celebrate'} size={KAI} appear />
      <Text accessibilityRole="header" style={[type.handTitle, styles.green, styles.center, styles.hand]}>
        {title}
      </Text>
      {end.extra ? null : <Text style={[type.callout, styles.ink, styles.center, styles.line]}>{t('review.end.line', { minutes: end.minutes })}</Text>}
      {days != null ? (
        <View testID="end-streak" style={styles.streak}>
          <Flame />
          <Text style={[type.bodyStrong, styles.streakText]}>{t('review.end.streak', { count: days })}</Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.card, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  inner: { flex: 1, padding: space[24], alignItems: 'center', justifyContent: 'center', gap: space[12] },
  tape: { position: 'absolute', top: TAPE_MIDDLE - TAPE.height / 2, alignSelf: 'center', transform: [{ rotate: '4deg' }] },
  center: { textAlign: 'center' },
  hand: { paddingHorizontal: Platform.OS === 'android' ? 0 : space[8] }, // Android: the room is inside the text (app-text.tsx)
  line: { maxWidth: 300 },
  text2: { color: colors.text2 },
  // The word cards start under the tape, never in the middle of a tall empty card (one word looked lost there).
  words: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-start', gap: space[12], paddingTop: space[24] },
  green: { color: colors.greenText },
  ink: { color: colors.text },
  streak: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  streakText: { color: colors.streak },
  // The room left under the line. Nothing in it scrolls or spills: what does not fit is never drawn (Chips).
  list: { alignSelf: 'stretch', flex: 1, marginTop: space[8], overflow: 'hidden' },
  probe: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0, alignItems: 'flex-start' },
  probeItem: { maxWidth: '100%' },
  probePlant: { width: CHIP_PLANT, height: CHIP_PLANT },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[8] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: CHIP_HEIGHT, maxWidth: '100%', paddingLeft: space[8] - 2, paddingRight: space[12] + 2, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.canvas },
  moreChip: { paddingLeft: space[12] + 2 },
  chipWord: { flexShrink: 1 },
  swipe: { position: 'absolute', bottom: -space[48], alignSelf: 'center', color: colors.text },
});
