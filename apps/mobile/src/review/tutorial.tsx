import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import type { Direction } from '@/api/client';
import { Text } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { useReduceMotion } from '@/components/use-reduce-motion';
import { play, tap } from '@/feel';
import { useT, type TextKey } from '@/i18n';
import { Kai } from '@/kai/kai';
import { boldAfterColon } from '@/onboarding/intro-copy';
import { card, colors, green, ink, lift, radius, space, type } from '@/theme/theme';
import { byPlace } from '@/widgets/how-to';

// The first-round tutorial (Figma O12a to O12e): five steps on the first card.
// 1 tap the card · 2 swipe left (Hard) · 3 swipe right (Got it) · 4 swipe up (Too easy) · 5 tap Undo.
export type TutorialStep = 1 | 2 | 3 | 4 | 5;
export const TUTORIAL_STEPS = 5;
// The swipe a step waits for (steps 2 to 4).
export const STEP_MOVE: Record<TutorialStep, Direction | null> = { 1: null, 2: 'hard', 3: 'got_it', 4: 'too_easy', 5: null };

const TEXT: Record<TutorialStep, { head: TextKey; line: TextKey }> = {
  1: { head: 'review.tutorial.flip.title', line: 'review.tutorial.flip.line' },
  2: { head: 'review.tutorial.hard.title', line: 'review.tutorial.hard.line' },
  3: { head: 'review.tutorial.gotIt.title', line: 'review.tutorial.gotIt.line' },
  4: { head: 'review.tutorial.tooEasy.title', line: 'review.tutorial.tooEasy.line' },
  5: { head: 'review.tutorial.undo.title', line: 'review.tutorial.undo.line' },
};
const MOVE_NAME: Record<Direction, TextKey> = { hard: 'review.tutorial.hard.do', got_it: 'review.tutorial.gotIt.do', too_easy: 'review.tutorial.tooEasy.do' };
const MOVE_ICON: Record<Direction, IconName> = { hard: 'left', got_it: 'right', too_easy: 'up' };

export const PANEL_SHARE = '34%'; // about one third of the screen
const TYPE_MS = 22; // per letter
const HINT = 56;
const COACH_KAI = 52; // Figma O12b: the small Kai on the coach sheet
const COACH_TITLE = 26;
const COACH_LINE = 18;
const SLIDE = 36; // how far the hint slides, in points
// Steps 2 and 3 are on the card's back, where the word and the speaker sit right under the picture. The side hints
// sit on the picture: their middle is the middle of the shortest the back picture can get (walkthrough 2026-12-08:
// they covered "el agua" and the speaker).
const SIDE_TOP = `${parseFloat(card.pictureBackLeast) / 2}%` as const;
const typing = process.env.NODE_ENV !== 'test'; // Jest reads the whole text at once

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

// The coach on the bottom third: green in V3 (Figma O12b). It never takes a touch: the card under it still gets the finger.
export function TutorialPanel({ step, bottomInset }: { step: TutorialStep; bottomInset: number }) {
  const t = useT();
  const title = t(TEXT[step].head);
  // The Hard step says where hard words show, as the stamp does: lock screen (iPhone), home screen (Android), nothing in a browser.
  const line = t(step === 2 ? byPlace({ lock: TEXT[2].line, home: 'review.tutorial.hard.lineHome', none: 'review.tutorial.hard.lineWeb' }) : TEXT[step].line);
  const titleShown = useTyped(title);
  const lineShown = useTyped(line, title.length * TYPE_MS);
  // Each step is Kai's new message: a soft tap and the short pop (round 5, part B).
  useEffect(() => {
    tap('soft');
    play('pop');
  }, [step]);
  return (
    <View testID="tutorial-panel" pointerEvents="none" style={[styles.panel, { paddingBottom: bottomInset + space[16] }]}>
      <View style={styles.panelHead}>
        <Kai state="idle" size={COACH_KAI} />
        <Text style={[type.label, styles.stepLabel]}>{t('review.tutorial.step', { n: step, total: TUTORIAL_STEPS })}</Text>
      </View>
      <Typed text={title} shown={titleShown} style={[type.title, styles.title]} boldFrom={boldAfterColon(title)[1] ? boldAfterColon(title)[0].length : 0} />
      <Typed text={line} shown={lineShown} style={[type.smallStrong, styles.line]} />
      <Text style={[type.small, styles.waits]}>{t('review.tutorial.waits')}</Text>
    </View>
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
      <Icon name="right" size={16} color={ink.onGreen} />
    </Animated.View>
  );
}

// The moving hint on the card: a dot that pulses (step 1) or an arrow that slides the way the card should go
// (steps 2 to 4). The arrow is also a button with the move's name, so the step can be done without a swipe
// (a screen reader, a switch).
export function TutorialHint({ step, onMove }: { step: TutorialStep; onMove(direction: Direction): void }) {
  const t = useT();
  const still = useReduceMotion();
  const move = STEP_MOVE[step];
  const at = useSharedValue(0);
  useEffect(() => {
    at.set(0);
    if (still || !typing) return;
    at.set(withRepeat(withSequence(withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }), withDelay(250, withTiming(0, { duration: 0 }))), -1));
    return () => cancelAnimation(at);
  }, [step, still, at]);
  const style = useAnimatedStyle(() => {
    const p = at.get();
    if (move === 'hard') return { opacity: 1 - p * 0.6, transform: [{ translateX: -SLIDE * p }] };
    if (move === 'got_it') return { opacity: 1 - p * 0.6, transform: [{ translateX: SLIDE * p }] };
    if (move === 'too_easy') return { opacity: 1 - p * 0.6, transform: [{ translateY: -SLIDE * p }] };
    return { opacity: 1 - p * 0.5, transform: [{ scale: 1 + p * 0.25 }] }; // the tap dot
  });
  if (step === 5) return null; // step 5 has a ring around Undo instead
  const place = move === 'hard' ? styles.hintLeft : move === 'got_it' ? styles.hintRight : move === 'too_easy' ? styles.hintTop : styles.hintMiddle;
  return (
    <View style={styles.hints} pointerEvents="box-none">
      <Animated.View style={[styles.hintPlace, place, style]} pointerEvents={move ? 'auto' : 'none'}>
        {move ? (
          <Pressable testID="tutorial-hint" accessibilityRole="button" accessibilityLabel={t(MOVE_NAME[move])} onPress={() => onMove(move)} style={styles.hint}>
            <Icon name={MOVE_ICON[move]} size={24} color={ink.onGreen} />
          </Pressable>
        ) : (
          <View testID="tutorial-hint" style={styles.hint}>
            <View style={styles.dot} />
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: PANEL_SHARE, zIndex: 10, paddingHorizontal: space[24], paddingTop: space[24], gap: space[8], borderTopLeftRadius: radius.card + space[8], borderTopRightRadius: radius.card + space[8], backgroundColor: green.forest },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: space[12], marginBottom: space[8] },
  stepLabel: { color: green.mint },
  // Figma O12b coach sheet: title 26 semibold, line 18 medium, "Kai waits until you do it" 14 at 80 % at the bottom.
  title: { color: ink.onGreen, fontSize: COACH_TITLE, lineHeight: COACH_TITLE + 6 },
  line: { color: ink.onGreen, fontSize: COACH_LINE, lineHeight: COACH_LINE + 7 },
  waits: { color: green.mint, opacity: 0.8, marginTop: 'auto', paddingTop: space[16] },
  clear: { color: 'transparent' },
  lead: { fontFamily: type.body.fontFamily },
  hints: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 5 },
  hintPlace: { position: 'absolute', width: HINT, height: HINT },
  hintLeft: { left: space[16] + SLIDE, top: SIDE_TOP, marginTop: -HINT / 2 },
  hintRight: { right: space[16] + SLIDE, top: SIDE_TOP, marginTop: -HINT / 2 },
  hintTop: { alignSelf: 'center', top: space[24] + SLIDE },
  hintMiddle: { alignSelf: 'center', top: '40%' },
  // Figma "gesture marker": a filled green circle with a white arrow.
  hint: { width: HINT, height: HINT, borderRadius: HINT / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.button, ...lift, shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  // Beside the round Kai button, in the row it has to itself at the bottom of the card's back (flashcard.tsx: the back
  // has 20 pt sides and 24 pt under the button). Over the cards (the top card has z-index 2).
  kaiCoach: { position: 'absolute', left: space[24] - space[4], right: space[24] - space[4] + card.kaiButton + space[8], bottom: space[24], minHeight: card.kaiButton, zIndex: 10, elevation: 10, flexDirection: 'row', alignItems: 'center', gap: space[8], paddingHorizontal: space[16], paddingVertical: space[8], borderRadius: radius.control, backgroundColor: green.forest, ...lift },
  kaiCoachText: { flex: 1, color: ink.onGreen, textAlign: 'right' },
  dot: { width: space[16] + space[4], height: space[16] + space[4], borderRadius: radius.pill, backgroundColor: ink.onGreen },
});
