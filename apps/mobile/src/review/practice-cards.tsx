import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/app-text';
import { Composer } from '@/components/chat/composer';
import { directionStyle, headingSide } from '@/components/chat/direction';
import { KaiText } from '@/components/chat/kai-text';
import { play, tap } from '@/feel';
import { useT } from '@/i18n';
import { sayWord } from '@/review/speak';
import { piecesRow } from '@/review/pieces-row';
import { SpeakerIcon } from '@/review/speaker-icon';
import { evenRows, isSpelled, longestTile, spellGroups, spellRows, spellTiles } from '@/review/spell';
import type { SentenceFeedback } from '@/review/types';
import { colors, layout, radius, space, type } from '@/theme/theme';

const SLOT_W = 38;
const SLOT_H = 44;
const SLOT_LEAST = 30; // a long word gets smaller slots before it takes a second line
const TILE = 48;
// Build 12 (item 101): a tile of a few letters is as wide as its letters need. A slot is as wide as a tile.
const GROUP_SIDES = 22;
const GROUP_LETTER = 13;
const GROUP_SHRINK = 8; // how much smaller a slot may get before the slots take a second line
const FLY_MS = 220;
// The room for the boxes before the card is measured: the card's width less its sides.
const FIRST_WIDTH = layout.frameWidth - 2 * layout.sideMargin - 2 * space[16];
const PLAY = 60;

type Host = { measureInWindow?: (done: (x: number, y: number, width: number, height: number) => void) => void } | null;

// V3 batch 3 (Figma PR6): Spell it. The word is heard (it plays when the card comes to the top, and on each tap of the
// big button), never shown. When the last slot is filled the answer is sent (`onDone`): right = all green, wrong = red
// slots and the word under them.
// Build 12 (Hamid, 2026-12-09, item 101): the tiles are syllables or small letter groups (`spellGroups`). A tap on a
// tile sends it flying to the next slot; a tap on it there (or on its slot) sends it back. Each move has a light tap
// and a short sound.
export function SpellBody({ word, voiceUrl, top, done, onDone }: { word: string; voiceUrl?: string | null; top: boolean; done: boolean; onDone(text: string, right: boolean): void }) {
  const t = useT();
  const slots = useMemo(() => spellGroups(word), [word]);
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
  const nextSlot = slots.findIndex((l, i) => l !== ' ' && placed[i] === null);
  // Single letters keep the letter boxes; groups get boxes as wide as the longest group.
  const longest = longestTile(tiles);
  const grouped = longest > 1;
  const tileWidth = grouped ? GROUP_SIDES + GROUP_LETTER * longest : TILE;
  const sizes = useMemo(() => (grouped ? { box: tileWidth, least: tileWidth - GROUP_SHRINK, gap: space[8], wordGap: space[12] } : { box: SLOT_W, least: SLOT_LEAST, gap: space[8], wordGap: space[12] }), [grouped, tileWidth]);
  const font = grouped ? type.headline : type.title;
  // The boxes are laid out in rows here, never left to wrap: no box alone on a line (walkthrough 2026-12-08).
  const [width, setWidth] = useState(FIRST_WIDTH);
  const slotRows = useMemo(() => spellRows(slots, width, sizes), [slots, width, sizes]);
  const tileRows = useMemo(() => evenRows(tiles.length, Math.max(1, Math.floor((width + space[8]) / (tileWidth + space[8])))), [tiles.length, width, tileWidth]);
  const slotWidth = slotRows.box;
  const slotViews = useRef<Record<number, Host>>({});

  const feel = () => {
    tap('light');
    play('tile');
  };
  const put = (tile: number) => {
    if (done || nextSlot < 0) return;
    feel();
    const now = placed.map((p, i) => (i === nextSlot ? tile : p));
    setPlaced(now);
    if (now.every((p, i) => slots[i] === ' ' || p !== null)) {
      const made = now.map((p, i) => (slots[i] === ' ' ? ' ' : tiles[p!]!));
      onDone(made.join(''), isSpelled(word, made));
    }
  };
  const takeBack = (slot: number) => {
    if (done || placed[slot] === null) return;
    feel();
    setPlaced(placed.map((p, i) => (i === slot ? null : p)));
  };

  return (
    <View style={styles.spell}>
      <Pressable testID="spell-play" accessibilityRole="button" accessibilityLabel={t('review.check.hearAgain')} onPress={say} style={({ pressed }) => [styles.play, pressed && styles.playPressed]}>
        <SpeakerIcon word={word} color={colors.white} />
      </Pressable>
      <Text style={[type.caption, styles.text2]}>{t('review.check.hearAgain')}</Text>
      <View testID="spell-slots" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.rows} accessibilityLabel={done ? undefined : t('review.check.spellSlots', { count: slots.filter((l) => l !== ' ').length })}>
        {slotRows.rows.map((row) => (
          <View key={row[0]} style={[styles.row, piecesRow(word)]}>
            {row.map((i) =>
              slots[i] === ' ' ? (
                <View key={i} style={styles.gap} />
              ) : (
                <Pressable
                  key={i}
                  ref={(view) => void (slotViews.current[i] = view as Host)}
                  testID={`spell-slot-${i}`}
                  accessibilityRole="button"
                  accessibilityLabel={letters[i] || t('review.check.emptySlot')}
                  disabled={done || placed[i] === null}
                  onPress={() => takeBack(i)}
                  style={[styles.slot, { width: slotWidth }, placed[i] !== null && styles.slotFilled, i === nextSlot && !done && styles.slotActive, done && (right ? styles.slotRight : styles.slotWrong)]}
                >
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[font, styles.ink, done && (right ? styles.green : styles.red)]}>
                    {letters[i]}
                  </Text>
                </Pressable>
              ),
            )}
          </View>
        ))}
      </View>
      {done && !right ? (
        <Text testID="spell-answer" style={[type.calloutMedium, styles.green, headingSide(word)]}>
          {t('review.check.spellAnswer', { word })}
        </Text>
      ) : null}
      <View style={[styles.rows, styles.tiles]}>
        {tileRows.map((row) => (
          <View key={row[0]} style={[styles.row, piecesRow(word)]}>
            {row.map((i) => {
              const slot = placed.indexOf(i);
              return <Tile key={i} id={i} label={tiles[i]!} font={font} width={tileWidth} slotWidth={slotWidth} slot={slot < 0 ? null : slot} slotViews={slotViews} done={done} onPress={() => (slot < 0 ? put(i) : takeBack(slot))} />;
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const FlyingPressable = Animated.createAnimatedComponent(Pressable);
type TileProps = { id: number; label: string; font: object; width: number; slotWidth: number; slot: number | null; slotViews: { current: Record<number, Host> }; done: boolean; onPress(): void };

// One tile. In a slot it lies over that slot: it flies there from its place among the tiles, and back when it is taken
// out. Where the places cannot be measured it stays where it is and turns pale, as a used tile did before.
function Tile({ id, label, font, width, slotWidth, slot, slotViews, done, onPress }: TileProps) {
  const reduce = useReducedMotion();
  const me = useRef<Host>(null);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const size = useSharedValue(1);
  // The slot the tile has flown to (null while it is at home, or where the places cannot be measured).
  const [flownTo, setFlownTo] = useState<number | null>(null);
  const flown = slot !== null && flownTo === slot;
  useEffect(() => {
    const move = (toX: number, toY: number, toSize: number) => {
      const how = { duration: reduce ? 0 : FLY_MS, easing: Easing.out(Easing.cubic) };
      x.set(withTiming(toX, how));
      y.set(withTiming(toY, how));
      size.set(withTiming(toSize, how));
    };
    if (slot === null) {
      move(0, 0, 1);
      return;
    }
    const to = slotViews.current[slot];
    const from = me.current;
    if (typeof to?.measureInWindow !== 'function' || typeof from?.measureInWindow !== 'function') return;
    let live = true;
    // The tile may still be on its way back: its own place is where it is now, less how far it has moved.
    const movedX = x.get();
    const movedY = y.get();
    from.measureInWindow((fx, fy, fw, fh) => {
      to.measureInWindow!((tx, ty, tw, th) => {
        if (!live || !fw || !tw) return;
        setFlownTo(slot);
        move(tx + tw / 2 - (fx + fw / 2 - movedX), ty + th / 2 - (fy + fh / 2 - movedY), Math.min(1, slotWidth / width));
      });
    });
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the tile changes its slot
  }, [slot]);
  // When the answer shows, the slots show the result: the tiles on them go away.
  const hidden = done && flown;
  const pale = done || (slot !== null && !flown);
  // The list is for the web only: on the phone Reanimated ignores it and warns, and a dev build shows that as a banner.
  const deps = Platform.OS === 'web' ? [hidden, pale] : undefined;
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: size.get() }], opacity: hidden ? 0 : pale ? PALE : 1 }), deps);
  return (
    <FlyingPressable
      ref={(view: unknown) => void (me.current = view as Host)}
      testID={`spell-tile-${id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: done, selected: slot !== null }}
      disabled={done}
      onPress={onPress}
      style={[styles.tile, { width }, slot !== null && flown && styles.tilePlaced, moving]}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit style={[font, styles.ink]}>
        {label}
      </Text>
    </FlyingPressable>
  );
}
const PALE = 0.35;

// The sentence's state on the card: nothing yet, waiting for Kai, Kai's verdict, or a failed try (the learner can send again).
export type SentenceState = { state: 'waiting'; text: string } | { state: 'done'; text: string; feedback: SentenceFeedback | null } | { state: 'failed'; text: string } | null;

// V3 batch 3 (Figma PR7, PR7b, PR7c): Make a sentence. No picture, no chat. "Write it or say it.", the text box with
// the mic (the chat's Composer). Then one small box with Kai's short verdict.
// Build 12 (Hamid, 2026-12-09):
// - item 100: the small title is the pill on top ("PRACTICE · MAKE A SENTENCE"); under it the word alone, big; the
//   text box takes the room that is left.
// - item 99: a fine sentence, or one with a tiny slip, gets "Great!" and thumbs up that float to the top. A real
//   grammar problem gets one short line with the fix in bold ("Use **were**, not **was**."). Kai is not strict.
//   An older server sends no `tip`: then the better sentence shows, as before.
// Build 18 (Hamid, 2026-12-09, item 111): Kai's answer is in two parts.
// - The feedback line, always: Kai's own `verdict` (short praise, or a kind "Next time, …" line for a poor sentence).
//   Green for a good sentence, ochre for a poor one; no box. The app's "Great!" only when Kai sent no line.
// - The tip, in its own small butter box under the line, only when Kai sent one (bold words between two stars).
//   The better sentence (`fix`) shows there only when there is no tip (an older server).
export function SentenceBody({ word, sentence, onSend }: { word: string; sentence: SentenceState; onSend(text: string): void }) {
  const t = useT();
  const feedback = sentence?.state === 'done' ? sentence.feedback : null;
  const tip = feedback?.tip ?? null;
  const good = !!feedback?.good && !tip && !feedback.fix;
  const line = feedback ? feedback.verdict.trim() || (feedback.good ? t('review.check.great') : '') : '';
  return (
    <View style={styles.sentence}>
      <Text testID="sentence-title" accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit style={[type.wordXL, styles.green, headingSide(word)]}>
        {word}
      </Text>
      <Text style={[type.callout, styles.text2]}>{t('review.check.sentenceHint')}</Text>
      {sentence && sentence.state !== 'failed' ? (
        <View testID="sentence-text" style={styles.written}>
          <Text style={[type.body, styles.ink, directionStyle(sentence.text)]}>{sentence.text}</Text>
        </View>
      ) : (
        <Composer where="sentence" area placeholder={t('review.check.sentencePlaceholder')} maxLength={300} defaultValue={sentence?.text ?? ''} onSend={onSend} />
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
        <>
          {line ? (
            <Text testID="sentence-feedback" style={[type.headline, feedback.good ? styles.green : styles.ochre, directionStyle(line)]}>
              {line}
            </Text>
          ) : null}
          {tip ? (
            <View testID="sentence-tip-box" style={styles.tip}>
              <KaiText testID="sentence-tip" text={tip} style={[type.callout, styles.ink, directionStyle(tip)]} boldStyle={[type.calloutMedium, styles.green]} boldTestID="sentence-tip-bold" />
            </View>
          ) : feedback.fix ? (
            <View testID="sentence-tip-box" style={styles.tip}>
              <Text style={[type.callout, styles.ink, directionStyle(feedback.fix)]}>{t('review.check.better', { sentence: feedback.fix })}</Text>
            </View>
          ) : null}
        </>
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
  slot: { width: SLOT_W, height: SLOT_H, borderRadius: radius.badge + 2, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] / 2, backgroundColor: colors.surface },
  slotFilled: { backgroundColor: colors.greenBg, borderColor: colors.greenBg },
  slotActive: { borderWidth: 2, borderColor: colors.button },
  slotRight: { backgroundColor: colors.greenBg, borderColor: colors.button },
  slotWrong: { backgroundColor: colors.hardTint, borderColor: colors.hard },
  tiles: { marginTop: space[24] },
  tile: { width: TILE, height: TILE, borderRadius: radius.control - 4, borderWidth: 1, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4], backgroundColor: colors.surface },
  tilePlaced: { backgroundColor: colors.greenBg, borderColor: colors.greenBg },

  sentence: { flex: 1, padding: space[24], paddingTop: space[16], gap: space[12] },
  written: { minHeight: 96, padding: space[16], borderRadius: 22, backgroundColor: colors.chip }, // Figma PR7c: as the sentence box
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  tip: { alignSelf: 'flex-start', maxWidth: '100%', paddingVertical: space[12], paddingHorizontal: space[16], borderRadius: radius.control, backgroundColor: colors.tooEasyTint },
  thumbs: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1 },
  thumb: { position: 'absolute', bottom: 0 },

  ink: { color: colors.text },
  text2: { color: colors.text2 },
  green: { color: colors.greenText },
  ochre: { color: colors.tooEasy },
  red: { color: colors.hard },
});
