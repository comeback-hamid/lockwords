import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { Composer } from '@/components/chat/composer';
import { directionStyle } from '@/components/chat/direction';
import { Icon } from '@/components/icon';
import { useT } from '@/i18n';
import { sayWord } from '@/review/speak';
import { evenRows, isSpelled, spellRows, spellSlots, spellTiles } from '@/review/spell';
import type { SentenceFeedback } from '@/review/types';
import { colors, layout, radius, space, type } from '@/theme/theme';

const SLOT_W = 38;
const SLOT_H = 44;
const SLOT_LEAST = 30; // a long word gets smaller slots before it takes a second line
const TILE = 48;
// The room for the boxes before the card is measured: the card's width less its sides.
const FIRST_WIDTH = layout.frameWidth - 2 * layout.sideMargin - 2 * space[16];
const SLOT_SIZES = { box: SLOT_W, least: SLOT_LEAST, gap: space[8], wordGap: space[12] };
const PLAY = 60;

// V3 batch 3 (Figma PR6): Spell it. The word is heard (it plays when the card comes to the top, and on each tap of the
// big button), never shown. Tap a tile to put it in the next slot; tap a filled slot to take its letter back. When the
// last slot is filled the answer is sent (`onDone`): right = all green, wrong = red slots and the word under them.
export function SpellBody({ word, voiceUrl, top, done, onDone }: { word: string; voiceUrl?: string | null; top: boolean; done: boolean; onDone(text: string, right: boolean): void }) {
  const t = useT();
  const slots = useMemo(() => spellSlots(word), [word]);
  const tiles = useMemo(() => spellTiles(word), [word]);
  // placed[i] = the tile index in slot i (null = empty). Gaps (spaces) are never filled.
  const [placed, setPlaced] = useState<(number | null)[]>(() => slots.map(() => null));
  const say = () => sayWord(word, voiceUrl ?? null);
  useEffect(() => {
    if (top) say();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the card comes to the top
  }, [top]);
  const letters = placed.map((p, i) => (slots[i] === ' ' ? ' ' : p === null ? '' : tiles[p]!));
  const right = done && isSpelled(word, letters);
  const used = new Set(placed.filter((p): p is number => p !== null));
  const nextSlot = slots.findIndex((l, i) => l !== ' ' && placed[i] === null);
  // The boxes are laid out in rows here, never left to wrap: no box alone on a line (walkthrough 2026-12-08).
  const [width, setWidth] = useState(FIRST_WIDTH);
  const slotRows = useMemo(() => spellRows(slots, width, SLOT_SIZES), [slots, width]);
  const tileRows = useMemo(() => evenRows(tiles.length, Math.max(1, Math.floor((width + space[8]) / (TILE + space[8])))), [tiles.length, width]);
  const slotWidth = slotRows.box;

  const put = (tile: number) => {
    if (done || nextSlot < 0) return;
    const now = placed.map((p, i) => (i === nextSlot ? tile : p));
    setPlaced(now);
    if (now.every((p, i) => slots[i] === ' ' || p !== null)) {
      const text = now.map((p, i) => (slots[i] === ' ' ? ' ' : tiles[p!]!)).join('');
      onDone(text, isSpelled(word, [...text]));
    }
  };
  const takeBack = (slot: number) => {
    if (done) return;
    setPlaced(placed.map((p, i) => (i === slot ? null : p)));
  };

  return (
    <View style={styles.spell}>
      <Pressable testID="spell-play" accessibilityRole="button" accessibilityLabel={t('review.check.hearAgain')} onPress={say} style={({ pressed }) => [styles.play, pressed && styles.playPressed]}>
        <Icon name="speaker" color={colors.white} />
      </Pressable>
      <Text style={[type.caption, styles.text2]}>{t('review.check.hearAgain')}</Text>
      <View testID="spell-slots" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.rows} accessibilityLabel={done ? undefined : t('review.check.spellSlots', { count: slots.filter((l) => l !== ' ').length })}>
        {slotRows.rows.map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map((i) =>
              slots[i] === ' ' ? (
                <View key={i} style={styles.gap} />
              ) : (
                <Pressable
                  key={i}
                  testID={`spell-slot-${i}`}
                  accessibilityRole="button"
                  accessibilityLabel={letters[i] || t('review.check.emptySlot')}
                  disabled={done || placed[i] === null}
                  onPress={() => takeBack(i)}
                  style={[styles.slot, { width: slotWidth }, placed[i] !== null && styles.slotFilled, i === nextSlot && !done && styles.slotActive, done && (right ? styles.slotRight : styles.slotWrong)]}
                >
                  <Text style={[type.title, styles.ink, done && (right ? styles.green : styles.red)]}>{letters[i]}</Text>
                </Pressable>
              ),
            )}
          </View>
        ))}
      </View>
      {done && !right ? (
        <Text testID="spell-answer" style={[type.calloutMedium, styles.green, directionStyle(word)]}>
          {t('review.check.spellAnswer', { word })}
        </Text>
      ) : null}
      <View style={[styles.rows, styles.tiles]}>
        {tileRows.map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map((i) => {
              const l = tiles[i]!;
              return (
                <Pressable
                  key={i}
                  testID={`spell-tile-${i}`}
                  accessibilityRole="button"
                  accessibilityLabel={l}
                  accessibilityState={{ disabled: used.has(i) || done }}
                  disabled={used.has(i) || done}
                  onPress={() => put(i)}
                  style={({ pressed }) => [styles.tile, pressed && styles.tilePressed, (used.has(i) || done) && styles.tileUsed]}
                >
                  <Text style={[type.title, styles.ink]}>{used.has(i) ? '' : l}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

// The sentence's state on the card: nothing yet, waiting for Kai, Kai's verdict, or a failed try (the learner can send again).
export type SentenceState = { state: 'waiting'; text: string } | { state: 'done'; text: string; feedback: SentenceFeedback | null } | { state: 'failed'; text: string } | null;

// V3 batch 3 (Figma PR7, PR7b, PR7c): Make a sentence. No picture, no chat. A big title with the word in green, "Write it
// or say it.", the text box with the mic (the chat's Composer). Then one small box: Kai's short verdict and, only when
// needed, the better sentence. Green for a good one (thumbs up fly from the bottom to the top), butter for a fix.
export function SentenceBody({ word, sentence, onSend }: { word: string; sentence: SentenceState; onSend(text: string): void }) {
  const t = useT();
  const [title1, title2 = ''] = t('review.check.sentenceTitle', { word: '\u0001' }).split('\u0001');
  const feedback = sentence?.state === 'done' ? sentence.feedback : null;
  const good = feedback?.good && !feedback.fix;
  return (
    <View style={styles.sentence}>
      <Text testID="sentence-title" accessibilityRole="header" style={[type.title, styles.ink]}>
        {title1}
        <Text style={[type.title, styles.green]}>{word}</Text>
        {title2}
      </Text>
      <Text style={[type.callout, styles.text2]}>{t('review.check.sentenceHint')}</Text>
      {sentence && sentence.state !== 'failed' ? (
        <View testID="sentence-text" style={styles.written}>
          <Text style={[type.body, styles.ink, directionStyle(sentence.text)]}>{sentence.text}</Text>
        </View>
      ) : (
        <Composer area placeholder={t('review.check.sentencePlaceholder')} maxLength={300} defaultValue={sentence?.text ?? ''} onSend={onSend} />
      )}
      {sentence?.state === 'waiting' ? (
        <View testID="sentence-waiting" style={styles.waiting} accessible accessibilityLabel={t('review.check.sentenceWaiting')}>
          <ActivityIndicator color={colors.muted} />
          <Text style={[type.callout, styles.text2]}>{t('review.check.sentenceWaiting')}</Text>
        </View>
      ) : sentence?.state === 'failed' ? (
        <Text testID="sentence-failed" style={[type.callout, styles.red]}>
          {t('review.check.sentenceFailed')}
        </Text>
      ) : feedback ? (
        <View testID="sentence-feedback" style={[styles.verdict, good ? styles.verdictGood : styles.verdictFix]}>
          <Text style={[type.headline, good ? styles.green : styles.ochre]}>{feedback.verdict}</Text>
          {feedback.fix ? <Text style={[type.callout, styles.ink, directionStyle(feedback.fix)]}>{t('review.check.better', { sentence: feedback.fix })}</Text> : null}
        </View>
      ) : null}
      {good ? <ThumbsUp /> : null}
    </View>
  );
}

// Thumbs up that float from the bottom of the card to the top, once. None with Reduce Motion.
const THUMBS = [
  { left: '8%', size: 22, delay: 0 },
  { left: '28%', size: 30, delay: 120 },
  { left: '48%', size: 24, delay: 60 },
  { left: '66%', size: 34, delay: 200 },
  { left: '84%', size: 26, delay: 90 },
] as const;
function ThumbsUp() {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <View testID="thumbs-up" pointerEvents="none" style={styles.thumbs}>
      {THUMBS.map((p, i) => (
        <Thumb key={i} {...p} />
      ))}
    </View>
  );
}
function Thumb({ left, size, delay }: (typeof THUMBS)[number]) {
  const rise = useSharedValue(0);
  useEffect(() => {
    rise.set(withDelay(delay, withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) })));
  }, [rise, delay]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -rise.get() * 420 }], opacity: 1 - rise.get() * 0.9 }));
  return (
    <Animated.View style={[styles.thumb, { left }, style]}>
      <Text style={{ fontSize: size, lineHeight: size + 4 }}>👍</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  spell: { flex: 1, alignItems: 'center', paddingHorizontal: space[16], paddingTop: space[16], paddingBottom: space[24], gap: space[12] },
  play: { width: PLAY, height: PLAY, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.button },
  playPressed: { backgroundColor: colors.buttonPressed },
  rows: { alignSelf: 'stretch', alignItems: 'center', gap: space[8] },
  row: { flexDirection: 'row', justifyContent: 'center', gap: space[8] },
  gap: { width: space[12] },
  slot: { width: SLOT_W, height: SLOT_H, borderRadius: radius.badge + 2, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  slotFilled: { backgroundColor: colors.greenBg, borderColor: colors.greenBg },
  slotActive: { borderWidth: 2, borderColor: colors.button },
  slotRight: { backgroundColor: colors.greenBg, borderColor: colors.button },
  slotWrong: { backgroundColor: colors.hardTint, borderColor: colors.hard },
  tiles: { marginTop: space[24] },
  tile: { width: TILE, height: TILE, borderRadius: radius.control - 4, borderWidth: 1, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  tilePressed: { backgroundColor: colors.chip },
  tileUsed: { opacity: 0.35 },

  sentence: { flex: 1, padding: space[24], paddingTop: space[16], gap: space[12] },
  written: { minHeight: 96, padding: space[16], borderRadius: 22, backgroundColor: colors.chip }, // Figma PR7c: as the sentence box
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  verdict: { padding: space[16], borderRadius: radius.control, gap: space[4] },
  verdictGood: { backgroundColor: colors.knowTint },
  verdictFix: { backgroundColor: colors.tooEasyTint },
  thumbs: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1 },
  thumb: { position: 'absolute', bottom: 0 },

  ink: { color: colors.text },
  text2: { color: colors.text2 },
  green: { color: colors.greenText },
  ochre: { color: colors.tooEasy },
  red: { color: colors.hard },
});
