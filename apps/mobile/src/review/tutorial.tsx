import { useEffect, useState, type ReactNode } from 'react';
import { I18nManager, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import type { Direction } from '@/api/client';
import { Text } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { play, tap } from '@/feel';
import { useT, type TextKey } from '@/i18n';
import { FitText, type Steps } from '@/review/fit-text';
import { roundFrame } from '@/review/frame';
import { card, green, ink, lift, radius, space, tutorial, type } from '@/theme/theme';

// The first-round tutorial (Figma V3 T1 to T5, Hamid approved 2026-12-14; it replaced the green coach sheet with Kai,
// O12a to O12e): five steps on the first card. 1 tap the card · 2 swipe left (Hard) · 3 swipe right (Got it) ·
// 4 swipe up (Too easy) · 5 tap Undo. One short tip in big text, a big arrow at the card's edge, the card that invites
// the move (src/review/nudge.ts), waves around Undo and five step dots. No Kai: Kai shows only after step 5.
export type TutorialStep = 1 | 2 | 3 | 4 | 5;
export const TUTORIAL_STEPS = 5;
// The swipe a step waits for (steps 2 to 4).
export const STEP_MOVE: Record<TutorialStep, Direction | null> = { 1: null, 2: 'hard', 3: 'got_it', 4: 'too_easy', 5: null };

const TIP: Record<TutorialStep, TextKey> = {
  1: 'review.tutorial.tip.flip',
  2: 'review.tutorial.tip.hard',
  3: 'review.tutorial.tip.gotIt',
  4: 'review.tutorial.tip.tooEasy',
  5: 'review.tutorial.tip.undo',
};
const MOVE_NAME: Record<Direction, TextKey> = { hard: 'review.tutorial.hard.do', got_it: 'review.tutorial.gotIt.do', too_easy: 'review.tutorial.tooEasy.do' };
const MOVE_ICON: Record<Direction, IconName> = { hard: 'left', got_it: 'right', too_easy: 'up' };
// Which way the arrow bobs: toward the move.
const BOB: Record<Direction, { x: number; y: number }> = { hard: { x: -1, y: 0 }, got_it: { x: 1, y: 0 }, too_easy: { x: 0, y: -1 } };

const TYPE_MS = 22; // per letter (the Kai button's coach)
const ARROW = tutorial.arrow;
const P = tutorial.pointer;
// The rows that hold a tip are taller than the tip: a phone drops the lines of a text that do not fit in a row of a
// fixed height (found on the simulator, 2026-12-15: "if it's hard" was missing under "Swipe left").
const SIDE_ROOM = ARROW * 2;
const UNDO_ROOM = roundFrame.controls * 2;
const GAP = space[12]; // between the arrow and its tip
// Steps 2 and 3 are on the card's back, where the word and the speaker sit right under the picture. The arrow and its tip
// sit on the picture: their middle is the middle of the shortest the back picture can get (walkthrough 2026-12-08: the
// old hints covered "el agua" and the speaker).
const SIDE_TOP = `${parseFloat(card.pictureBackLeast) / 2}%` as const;
// Step 1: the tip's point sits on the front picture's lower edge.
const FLIP_TIP_BOTTOM = `${100 - parseFloat(card.pictureFront)}%` as const;
// Step 5: Undo's middle, from the card's left edge (src/review/round-top.tsx: the 24 pt icon lines up with the card).
const UNDO_MIDDLE = 12;
// Its tip stands beside it, in the same row (Hamid's iPhone, 2026-12-15: under Undo it covered the label of a practice
// card), after the biggest ring and the tip's triangle. It ends before the speaker at the other side.
const UNDO_TIP_LEFT = UNDO_MIDDLE + (tutorial.wave * tutorial.waveMost) / 2 + P + space[4] / 2;
const UNDO_TIP_END = space[24] + space[8];
// Left stays left in a right-to-left app language. The phone's layout takes `direction`; a browser page is never
// mirrored by us, and react-native-web does not know the style.
export const LTR = Platform.OS === 'web' ? {} : ({ direction: 'ltr' } as const);
const typing = process.env.NODE_ENV !== 'test'; // Jest reads the whole text at once
const moving = typing; // Jest has no frames: the loops stand still

// Text that types in, letter by letter. The letters not typed yet are there but clear, so nothing jumps.
function useTyped(text: string, startAfter = 0): number {
  const [typed, setTyped] = useState({ text, n: 0 });
  useEffect(() => {
    if (!typing) return;
    let n = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = setTimeout(() => {
      timer = setInterval(() => {
        n += 1;
        setTyped({ text, n });
        if (n >= text.length && timer) clearInterval(timer);
      }, TYPE_MS);
    }, startAfter);
    return () => {
      clearTimeout(start);
      if (timer) clearInterval(timer);
    };
  }, [text, startAfter]);
  if (!typing) return text.length;
  return typed.text === text ? Math.min(typed.n, text.length) : 0; // a new text starts from nothing
}

// `boldFrom`: the letters before it are in the regular weight, so what the swipe does stands out
// ("Swipe right: **less review**", build 12 feedback, item 81). 0 = the whole text keeps its style.
function Typed({ text, shown, style, boldFrom = 0 }: { text: string; shown: number; style: object[]; boldFrom?: number }) {
  return (
    <Text accessibilityLabel={text} style={style}>
      {boldFrom > 0 ? <Text style={styles.lead}>{text.slice(0, Math.min(shown, boldFrom))}</Text> : null}
      {text.slice(Math.min(shown, boldFrom), shown)}
      {shown < text.length ? <Text style={styles.clear}>{text.slice(shown)}</Text> : null}
    </Text>
  );
}

// The Kai button's coach (build 18, Hamid 2026-12-09, item 117): the first time the back of a card shows its round Kai
// button, the green coach sits beside it and says what it does. An arrow points at the button. Like the coach of the
// swipe lesson it never takes a touch (the card under it is still flipped and swiped), and it comes with Kai's soft tap
// and pop. The round screen shows it once per install (src/review/kai-hint.ts) and takes it away with the card.
export function KaiButtonCoach() {
  const t = useT();
  const text = t('review.tutorial.kai');
  const shown = useTyped(text);
  useEffect(() => {
    tap('soft');
    play('pop');
  }, []);
  return (
    <Animated.View testID="kai-coach" entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} pointerEvents="none" style={styles.kaiCoach}>
      <Typed text={text} shown={shown} style={[type.smallStrong, styles.kaiCoachText]} />
      {/* A mirrored phone has the Kai button on the left. */}
      <Icon name={I18nManager.isRTL ? 'left' : 'right'} size={16} color={ink.onGreen} />
    </Animated.View>
  );
}

// The tip: one short line or two in big text on forest green, with a small triangle that points at what to do.
// The tip's own box has no padding, and the triangle's place has no percents. A phone measures `100%` of a floating box
// inside its parent's padding, so the triangle lay on the text (2026-12-15: the cut "T" of "Tap to go back"), and `50%`
// of the width the tip had before it shrank to its text, so the triangle stood near the tip's end. A browser does neither.
// `oneLine` (step 5): the row of Undo has room for one line, so a long text gets smaller letters first.
function Tip({ step, point, oneLine = false, style }: { step: TutorialStep; point: 'up' | 'down' | 'left' | 'right'; oneLine?: boolean; style?: object }) {
  const t = useT();
  const text = t(TIP[step]);
  // Step 5's layer is mirrored with the phone, so its strip is at the other end of the tip there. The triangle itself is
  // held left to right (a mirrored phone swaps the widths of side borders but not their colors, and nothing is drawn),
  // so its shape is turned here.
  const shape = step === 5 && I18nManager.isRTL ? 'right' : point;
  return (
    <View testID="tutorial-tip" accessibilityRole="text" accessibilityLabel={text.replace(/\n/g, ' ')} style={[styles.tip, style]}>
      <View testID="tutorial-tip-inside" style={[styles.tipInside, oneLine && styles.tipInsideLow]}>
        {oneLine ? <FitText text={text} steps={TIP_STEPS} maxLines={1} style={styles.tipColor} /> : <Text style={[TIP_STEPS[0], styles.tipColor]}>{text}</Text>}
      </View>
      <View testID="tutorial-tip-pointer" style={[styles.pointer, POINTER_SIDE[point]]}>
        <View testID={`tutorial-tip-triangle-${shape}`} style={[POINTER[shape], LTR]} />
      </View>
    </View>
  );
}

// A value that goes 0 → 1 again and again (`back`: then 1 → 0). Still with Reduce Motion, and in Jest (no frames).
function useLoop(ms: number, { back = false, delay = 0, restMs = 0 }: { back?: boolean; delay?: number; restMs?: number } = {}) {
  const still = useReduceMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(0);
    if (still || !moving) return;
    const one = withTiming(1, { duration: ms, easing: back ? Easing.inOut(Easing.sin) : Easing.out(Easing.cubic) });
    const loop = back ? withRepeat(one, -1, true) : withRepeat(withSequence(one, withTiming(0, { duration: 0 }), withDelay(restMs, withTiming(0, { duration: 0 }))), -1);
    p.set(withDelay(delay, loop));
    return () => cancelAnimation(p);
  }, [still, p, ms, back, delay, restMs]);
  return { p, still: still || !moving };
}

// Steps 2 to 4: the big arrow at the card's left edge, right edge or top, and its tip beside or under it. The arrow bobs
// toward the move. It is also a button with the move's name, so the step can be done without a swipe (a screen reader,
// a switch). Left and right are never mirrored: the swipe means the same in every language.
export function TutorialHint({ step, onMove }: { step: TutorialStep; onMove(direction: Direction): void }) {
  const t = useT();
  const move = STEP_MOVE[step];
  const short = useWindowDimensions().height < tutorial.shortPhone;
  const { p } = useLoop(tutorial.bobMs, { back: true });
  const bob = useAnimatedStyle(() => {
    const way = move ? BOB[move] : { x: 0, y: 0 };
    return { transform: [{ translateX: way.x * tutorial.arrowBob * p.get() }, { translateY: way.y * tutorial.arrowBob * p.get() }] };
  });
  if (!move) return null;
  const arrow = (
    <Animated.View style={bob}>
      <Pressable testID="tutorial-hint" accessibilityRole="button" accessibilityLabel={t(MOVE_NAME[move])} onPress={() => onMove(move)} style={styles.arrow}>
        <View style={styles.arrowIcon}>
          <Icon name={MOVE_ICON[move]} size={24} color={ink.onGreen} />
        </View>
      </Pressable>
    </Animated.View>
  );
  if (move === 'too_easy')
    return (
      <View style={[styles.upPlace, short && styles.upPlaceShort]} pointerEvents="box-none">
        {arrow}
        <Tip step={step} point="up" style={styles.upTip} />
      </View>
    );
  return (
    <View style={[styles.sidePlace, move === 'hard' ? styles.sideLeft : styles.sideRight]} pointerEvents="box-none">
      {arrow}
      <Tip step={step} point={move === 'hard' ? 'left' : 'right'} style={styles.sideTip} />
    </View>
  );
}

// Step 1: a ring under the speaker that pulses, where the finger goes.
function TapRing() {
  const { p, still } = useLoop(700, { restMs: 1300 });
  const pulse = useAnimatedStyle(() => (still ? {} : { opacity: 0.9 * (1 - p.get()), transform: [{ scale: 0.8 + 0.8 * p.get() }] }));
  return (
    <View testID="tutorial-tap-ring" style={styles.tapPlace} pointerEvents="none">
      <Animated.View style={[styles.tapRing, pulse]} />
      <View style={styles.tapDot} />
    </View>
  );
}

// Everything the tutorial draws over the card, by step. It never takes a touch, except the arrow.
export function TutorialLayer({ step, onMove }: { step: TutorialStep; onMove(direction: Direction): void }) {
  // Each new step comes with a soft tap (no sound: the steps are not Kai's messages any more).
  useEffect(() => {
    tap('soft');
  }, [step]);
  return (
    // Steps 1 to 4 teach a swipe: left is left. Step 5 points at Undo, which a mirrored phone (Persian, Arabic) draws on
    // the right: its layer goes with the phone.
    <View testID="tutorial-layer" style={[styles.layer, step !== 5 && LTR]} pointerEvents="box-none">
      {step === 1 ? (
        <>
          <View style={styles.flipPlace} pointerEvents="none">
            <Tip step={1} point="down" />
          </View>
          <TapRing />
        </>
      ) : step === 5 ? (
        <View style={styles.undoPlace} pointerEvents="none">
          <Tip step={5} point="left" oneLine style={styles.undoTip} />
        </View>
      ) : (
        <TutorialHint step={step} onMove={onMove} />
      )}
    </View>
  );
}

// Step 5: three rings ripple out from Undo, one every half second (Figma T5). With Reduce Motion one ring stands still.
export function UndoWaves({ children }: { children: ReactNode }) {
  return (
    <View testID="undo-waves" style={styles.waves}>
      {[0, 1, 2].map((i) => (
        <Wave key={i} delay={(i * tutorial.waveMs) / 3} />
      ))}
      {children}
    </View>
  );
}

function Wave({ delay }: { delay: number }) {
  const { p, still } = useLoop(tutorial.waveMs, { delay });
  const style = useAnimatedStyle(() => (still ? { opacity: delay === 0 ? 1 : 0 } : { opacity: 0.9 * (1 - p.get()), transform: [{ scale: 0.6 + (tutorial.waveMost - 0.6) * p.get() }] }));
  return <Animated.View pointerEvents="none" style={[styles.wave, style]} />;
}

// Five small dots under the swipe labels; the current step's dot is long.
export function TutorialDots({ step }: { step: TutorialStep }) {
  return (
    <View testID="tutorial-dots" style={styles.dots}>
      {[1, 2, 3, 4, 5].map((n) => (
        <View key={n} testID={`tutorial-dot-${n}`} style={[styles.dot, n === step && styles.dotNow]} />
      ))}
    </View>
  );
}

const triangle = { width: 0, height: 0, borderStyle: 'solid', borderColor: 'transparent' } as const;
const POINTER = StyleSheet.create({
  down: { ...triangle, borderLeftWidth: P, borderRightWidth: P, borderTopWidth: P, borderTopColor: green.forest },
  up: { ...triangle, borderLeftWidth: P, borderRightWidth: P, borderBottomWidth: P, borderBottomColor: green.forest },
  left: { ...triangle, borderTopWidth: P, borderBottomWidth: P, borderRightWidth: P, borderRightColor: green.forest },
  right: { ...triangle, borderTopWidth: P, borderBottomWidth: P, borderLeftWidth: P, borderLeftColor: green.forest },
});
// The triangle's place: a strip as long as the tip's side, just outside it, with the triangle in its middle.
const POINTER_SIDE = StyleSheet.create({
  down: { bottom: -P, left: 0, right: 0, alignItems: 'center' },
  up: { top: -P, left: 0, right: 0, alignItems: 'center' },
  left: { left: -P, top: 0, bottom: 0, justifyContent: 'center' },
  right: { right: -P, top: 0, bottom: 0, justifyContent: 'center' },
});

const tipFont = { fontFamily: type.title.fontFamily };
const TIP_STEPS: Steps = [{ ...tipFont, fontSize: tutorial.tipSize, lineHeight: tutorial.tipLine }, { ...tipFont, ...tutorial.tipSmaller[0] }, { ...tipFont, ...tutorial.tipSmaller[1] }];

const styles = StyleSheet.create({
  // Over the card (the top card has z-index 2).
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 5, elevation: 5 },
  tip: { borderRadius: tutorial.tipRadius, backgroundColor: green.forest, ...lift, shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  tipInside: { paddingHorizontal: space[16] + space[4], paddingVertical: space[12] },
  tipInsideLow: { paddingHorizontal: space[16], paddingVertical: space[8] },
  tipColor: { color: ink.onGreen },
  pointer: { position: 'absolute' },
  arrow: { width: ARROW, height: ARROW, borderRadius: ARROW / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: green.forest, ...lift, shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 6 },
  arrowIcon: { transform: [{ scale: ARROW / 2 / 24 }] }, // the 24 pt arrow, drawn at half the circle
  sidePlace: { position: 'absolute', top: SIDE_TOP, marginTop: -SIDE_ROOM / 2, height: SIDE_ROOM, flexDirection: 'row', alignItems: 'center', gap: GAP + P, ...LTR },
  sideLeft: { left: -space[8], width: '100%' },
  sideRight: { right: -space[8], width: '100%', flexDirection: 'row-reverse' },
  sideTip: { alignSelf: 'center', flexShrink: 1 },
  upPlace: { position: 'absolute', top: 0, left: space[8], right: space[8], alignItems: 'center', gap: GAP + P, ...LTR },
  // A short phone's picture is lower than the arrow and the tip: they start higher, so the tip ends on the picture and the
  // word under it stays free (simulator, iPhone SE, 2026-12-15).
  upPlaceShort: { top: -ARROW / 2 },
  upTip: { alignSelf: 'center' },
  flipPlace: { position: 'absolute', left: space[16], right: space[16], bottom: FLIP_TIP_BOTTOM, marginBottom: P + space[4], alignItems: 'center' },
  // Its middle is the middle of Undo's row, above the card (src/review/round-top.tsx).
  undoPlace: { position: 'absolute', top: -(roundFrame.cardTop + (roundFrame.controls + UNDO_ROOM) / 2), height: UNDO_ROOM, left: UNDO_TIP_LEFT, right: UNDO_TIP_END, flexDirection: 'row', alignItems: 'center' },
  undoTip: { flexShrink: 1 },
  // Under the speaker, above "Tap to flip" (Figma T1).
  tapPlace: { position: 'absolute', bottom: space[48] + space[4], alignSelf: 'center', width: tutorial.tapRing, height: tutorial.tapRing, alignItems: 'center', justifyContent: 'center' },
  tapRing: { position: 'absolute', width: tutorial.tapRing, height: tutorial.tapRing, borderRadius: tutorial.tapRing / 2, borderWidth: 3, borderColor: green.forest },
  tapDot: { width: tutorial.tapRing / 2, height: tutorial.tapRing / 2, borderRadius: tutorial.tapRing / 4, backgroundColor: green.pale, borderWidth: 2, borderColor: green.forest },
  waves: { alignItems: 'center', justifyContent: 'center' },
  wave: { position: 'absolute', width: tutorial.wave, height: tutorial.wave, borderRadius: tutorial.wave / 2, borderWidth: 3, borderColor: green.forest },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space[8], ...LTR },
  dot: { width: tutorial.dot, height: tutorial.dot, borderRadius: tutorial.dot / 2, backgroundColor: green.pale },
  dotNow: { width: tutorial.dotLong, backgroundColor: green.forest },
  // The Kai button's coach: beside the round Kai button, in the row it has to itself at the bottom of the card's back
  // (flashcard.tsx: the back has 20 pt sides and 24 pt under the button). Over the cards (the top card has z-index 2).
  kaiCoach: { position: 'absolute', left: space[24] - space[4], right: space[24] - space[4] + card.kaiButton + space[8], bottom: space[24], minHeight: card.kaiButton, zIndex: 10, elevation: 10, flexDirection: 'row', alignItems: 'center', gap: space[8], paddingHorizontal: space[16], paddingVertical: space[8], borderRadius: radius.control, backgroundColor: green.forest, ...lift },
  kaiCoachText: { flex: 1, color: ink.onGreen, textAlign: 'right' },
  clear: { color: 'transparent' },
  lead: { fontFamily: type.body.fontFamily },
});
