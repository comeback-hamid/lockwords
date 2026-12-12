import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { useReduceMotion } from '@/components/use-reduce-motion';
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

const KAI = kaiSizeFor(160);
const BIG_PLANT = 96;
const ROW_PLANT = 32;
const TAPE_MIDDLE = 11;
const COUNT_MS = 700; // the streak number waits this long, then counts up by one
const animate = process.env.NODE_ENV !== 'test'; // Jest sees the end state at once

// The cards of this session, in order: the celebration, then the planted words and the watered words when there are any.
export type EndCardKind = 'celebrate' | 'planted' | 'watered';
export function endCardsOf(end: SessionEnd): EndCardKind[] {
  return ['celebrate', ...(end.planted.length ? (['planted'] as const) : []), ...(end.watered.length ? (['watered'] as const) : [])];
}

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
              <>
                <WordPlant testID={`end-big-${kind}`} stage={kind === 'planted' ? 0 : 1} event={{ id: `${end.stamp}:big-${kind}`, action: kind === 'planted' ? 'plant' : 'water', from: kind === 'planted' ? 'empty' : 1 }} size={BIG_PLANT} />
                <Text accessibilityRole="header" style={[type.handTitle, styles.green, styles.center, styles.hand]}>
                  {title}
                </Text>
                <ScrollView style={styles.list} contentContainerStyle={styles.listInner}>
                  {words.map((w) => (
                    <Row key={w.id} word={w} />
                  ))}
                </ScrollView>
              </>
            )}
          </Pressable>
          <WashiTape testID="end-tape" style={styles.tape} />
        </Animated.View>
      </GestureDetector>
      <Text style={[type.small, styles.swipe]}>{t('review.roundCard.swipe')}</Text>
    </>
  );
}

function Row({ word }: { word: EndWord }) {
  return (
    <View testID={`end-word-${word.id}`} style={styles.row}>
      <WordPlant testID={`end-plant-${word.id}`} stage={word.after.stage} event={word.event ?? undefined} size={ROW_PLANT} />
      <LangText style={[type.bodyStrong, styles.ink]}>{word.word}</LangText>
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
  hand: { paddingHorizontal: space[8] },
  line: { maxWidth: 280 },
  green: { color: colors.greenText },
  ink: { color: colors.text },
  streak: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  streakText: { color: colors.streak },
  list: { alignSelf: 'stretch', flexGrow: 0 },
  listInner: { gap: space[8], paddingHorizontal: space[8] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  swipe: { position: 'absolute', bottom: -space[48], alignSelf: 'center', color: colors.text },
});
