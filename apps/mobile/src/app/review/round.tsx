import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { LangText } from '@/components/lang-text';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Direction } from '@/api/client';
import { api } from '@/auth/boot';
import { Icon, type IconName } from '@/components/icon';
import { useT } from '@/i18n';
import { shownTitle } from '@/i18n/app-language';
import { Kai } from '@/kai/kai';
import { useBlockBack } from '@/platform/back';
import { rightAnswerMs } from '@/review/check-timing';
import { isTutorial, takeTutorial, useTutorialRoute } from '@/review/first-round';
import { KeyHints } from '@/platform/key-hints';
import { ROUND_TEST_ID, useRoundKeys } from '@/platform/round-keys';
import { Flashcard, type CardRole } from '@/review/flashcard';
import { roundFrame } from '@/review/frame';
import { isIntroDone, markIntroDone } from '@/review/intro';
import { QuickCheckCard } from '@/review/quick-check';
import { advance, cameBack, getRound, leftForUseIt, putBack, replaceCurrent, swiped, undone, useRound } from '@/review/round-store';
import { loadReviewRules, useEasyDays } from '@/review/rules';
import { saveCheck, saveSwipe, savesDone } from '@/review/saver';
import { streakToShow } from '@/review/streak';
import { STEP_MOVE, TutorialHint, TutorialPanel, type TutorialStep } from '@/review/tutorial';
import { itemId, type CheckItem, type RoundItem } from '@/review/types';
import { useSwipe } from '@/review/use-swipe';
import { card as cardTokens, colors, layout, lift, radius, space, type } from '@/theme/theme';

// How long a card that left stays drawn (its flight off the screen, with a little room).
const LEAVE_MS = 450;

// `picked`: a quick check's answer, kept with the copy that leaves so its marks stay while it flies off.
type Leaving = { key: string; item: RoundItem; flipped: boolean; picked: number | null; sentOff: Direction | null };
// The web app's keys still have their V1 names (src/platform/round-keys.ts).
const KEY_MOVE = { hard: 'hard', easy: 'got_it', known: 'too_easy' } as const;

// A review round (Figma O12 / A3–A7, PR1–PR3): one item at a time. An item is a word card or a quick check.
// Two homes: inside the Review tab (`inTab`: the tab bar stays, Figma A3), and as its own screen for the very
// first round (the onboarding practice, Figma O12: no tab bar).
//
// A swipe never waits for the server: the card leaves at once and the next one is already there. The save runs
// in the background (src/review/saver.ts). If it fails, the card comes back as the next card with a message.
//
// The very first round opens with the tutorial (Figma O12a to O12e; `startFirstRound` in src/review/first-round.ts):
// five steps on the first card. Its moves are practice: nothing is sent, and the card is in the round at the end.
export default function RoundScreen({ inTab = false, onDone }: { inTab?: boolean; onDone?: () => void }) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { items, index } = useRound();
  const item = items[index];
  const next = items[index + 1];
  const card = item?.kind === 'card' ? item.card : undefined;
  const check = item?.kind === 'check' ? item.check : undefined;
  useBlockBack(item !== undefined); // Android: Back (and the edge swipe that is Back) does not leave a round
  const gotItDays = useEasyDays();
  // Which card is flipped (by id), so a new card always starts on its front.
  const [flippedId, setFlippedId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  // Undo is offered right after a swipe, for that swipe only.
  const [canUndo, setCanUndo] = useState(false);
  // Swipes not saved yet. The round does not end while one is open: a failed save brings its card back.
  const [pending, setPending] = useState(0);
  // Cards on their way off the screen. `era` changes when the round moves backwards (Undo, a failed save), so a
  // card that comes back is drawn new and not mixed up with its own leaving copy.
  const [leaving, setLeaving] = useState<Leaving[]>([]);
  const [era, setEra] = useState(0);
  // The answer on the quick check that is on screen (by item, so the next check starts clean).
  const [picked, setPicked] = useState<{ id: string; choice: number } | null>(null);
  // The tutorial's step (0 = no tutorial). `practiceGone`: the practice card flew off in step 4 and waits for Undo.
  const asked = useTutorialRoute();
  // The tutorial is taught on a word card, in the full-screen round only.
  const [withTutorial] = useState(() => !inTab && (asked || isTutorial()) && getRound().items[0]?.kind === 'card');
  const [step, setStep] = useState<TutorialStep | 0>(withTutorial ? 1 : 0);
  const [practice, setPractice] = useState(0);
  const [practiceGone, setPracticeGone] = useState(false);
  // The streak card (A7) shows once, after half of the items this round started with.
  const [half] = useState(() => (items.length >= 2 ? Math.ceil(items.length / 2) : -1));
  const [streak, setStreak] = useState<number | null>(null);
  const streakAsked = useRef(false);
  // The full-screen round has a Close button, except in the very first round (the onboarding practice, Figma O12).
  const [canClose, setCanClose] = useState(false);
  // Quick checks whose answer could not be saved: their "next item" timer must not move the round on.
  const notSavedChecks = useRef(new Set<string>());
  const undoing = useRef(false);
  const live = useRef(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // How far the top card is dragged (0..1), shared with the card under it.
  const lead = useSharedValue(0);

  useEffect(() => {
    live.current = true;
    void loadReviewRules();
    takeTutorial(); // the flag is for this round only
    const pendingTimers = timers.current;
    return () => {
      live.current = false;
      pendingTimers.forEach(clearTimeout);
    };
  }, []);
  useEffect(() => {
    if (inTab) return;
    let on = true;
    // The first round (the one with the tutorial) has no Close button.
    void isIntroDone().then((seen) => on && setCanClose(seen && !withTutorial));
    return () => {
      on = false;
    };
  }, [inTab, withTutorial]);

  // Past the last card (by a swipe here or by "Next card" in Use it), and every swipe saved: leave the round.
  // `pending` alone is not enough: on a swipe the card's place changes at once and `pending` goes up a moment later,
  // so for one render the round looked done while its last swipe was still on its way. The Review tab then asked the
  // server too early and showed "1 card due today" again (found on Android, 2026-11-25). So the saver has the last word.
  const done = index >= items.length && pending === 0;
  useEffect(() => {
    if (!done) return;
    let on = true;
    void savesDone().then(() => {
      const round = getRound();
      if (!on || round.index < round.items.length) return; // a newer render took over, or a failed save put the card back
      if (onDone) return onDone();
      // A full-screen round that ends opens the Review tab (V2: Review home with the widget card, Figma O14).
      // The first one is marked, so the next rounds open inside the tab.
      void markIntroDone().then(() => on && router.replace('/(tabs)/review'));
    });
    return () => {
      on = false;
    };
  }, [done, router, onDone]);

  const keyOf = (i: number, it: RoundItem) => `${era}:${practice}:${i}:${itemId(it)}`;
  const startOver = useCallback(() => {
    setLeaving([]);
    setEra((n) => n + 1);
  }, []);
  // The item on top starts to leave: its copy flies off while the next item is already there.
  const leave = useCallback((key: string, it: RoundItem, flipped: boolean, choice: number | null, sentOff: Direction | null) => {
    setLeaving((list) => [...list, { key, item: it, flipped, picked: choice, sentOff }]);
    timers.current.push(setTimeout(() => setLeaving((list) => list.filter((l) => l.key !== key)), LEAVE_MS));
  }, []);
  // A swipe or an answer could not be saved after a few tries: its item is the next item again.
  const notSaved = useCallback(
    (it: RoundItem) => {
      const now = getRound();
      const current = now.items[now.index];
      if (!current || itemId(current) !== itemId(it)) putBack(it);
      if (it.kind === 'check') notSavedChecks.current.add(it.check.id);
      setPicked(null);
      setFailed(true);
      setCanUndo(false);
      startOver();
    },
    [startOver],
  );

  // The card leaves now; the server hears about it in the background.
  const commit = useCallback(
    (direction: Direction, byButton: boolean) => {
      const round = getRound();
      const current = round.items[round.index];
      if (!current || current.kind !== 'card' || current.card.lookOnly) return; // a look card is never swiped
      const key = `${era}:${practice}:${round.index}:${itemId(current)}`;
      if (step) {
        // The tutorial: only the step's own move counts, and it is practice. The same card comes back for the next
        // step; after step 4 it stays away until Undo (step 5) brings it back.
        if (direction !== STEP_MOVE[step]) return;
        leave(key, current, true, null, byButton ? direction : null);
        setPractice((n) => n + 1);
        if (step === 4) setPracticeGone(true);
        setStep((step + 1) as TutorialStep);
        return;
      }
      leave(key, current, flippedId === current.card.id, null, byButton ? direction : null);
      swiped();
      setFailed(false);
      setCanUndo(true);
      setPending((n) => n + 1);
      if (round.index + 1 === half && !streakAsked.current) {
        streakAsked.current = true;
        void streakToShow().then((days) => live.current && setStreak(days));
      }
      void saveSwipe(current.card.id, direction).then((result) => {
        if (!live.current) return;
        setPending((n) => n - 1);
        if (!result) notSaved(current);
        else if (result !== 'saved' && result.again) cameBack({ ...current.card, stage: result.stage });
      });
    },
    [era, practice, step, flippedId, half, leave, notSaved],
  );

  // A quick check goes on to the next item (after its answer, or as a skip).
  const checkLeaves = useCallback(
    (it: RoundItem, choice: number | null, sentOff: Direction | null) => {
      const round = getRound();
      const current = round.items[round.index];
      if (!current || itemId(current) !== itemId(it)) return false; // it left already (a tap and the timer)
      leave(`${era}:${practice}:${round.index}:${itemId(it)}`, it, false, choice, sentOff);
      swiped();
      setCanUndo(true);
      return true;
    },
    [era, practice, leave],
  );
  // The server hears the answer (or the skip) in the background, in order with the swipes.
  const sendCheck = useCallback(
    (it: CheckItem, choice: number | null) => {
      setFailed(false);
      setPending((n) => n + 1);
      void saveCheck(it.check.id, choice).then((result) => {
        if (!live.current) return;
        setPending((n) => n - 1);
        if (!result) notSaved(it);
      });
    },
    [notSaved],
  );
  const pick = (it: CheckItem, choice: number) => {
    if (picked?.id === it.check.id) return;
    notSavedChecks.current.delete(it.check.id);
    setPicked({ id: it.check.id, choice });
    setCanUndo(false); // Undo comes back when this check has left: it then takes back this answer
    sendCheck(it, choice);
    // Right: on by itself. Wrong: the learner reads the right answer and taps to go on.
    if (choice === it.check.answer) timers.current.push(setTimeout(() => live.current && !notSavedChecks.current.has(it.check.id) && checkLeaves(it, choice, 'got_it'), rightAnswerMs()));
  };
  // A skip changes nothing: the check leaves and its word is there as a normal card (unless that word was already
  // swiped in this round, as in the first round, where the checks are extra items, or the check is practice).
  // A skip is not a step for Undo.
  const skip = (it: CheckItem, byButton: boolean) => {
    const round = getRound();
    const current = round.items[round.index];
    if (!current || itemId(current) !== itemId(it)) return;
    leave(`${era}:${practice}:${round.index}:${itemId(it)}`, it, false, null, byButton ? 'too_easy' : null);
    const swipedHere = round.items.some((x, i) => i < round.index && x.kind === 'card' && x.card.id === it.check.cardId);
    // A practice check (round 2: a next round tests the words of the round before) never comes back as a card.
    if (it.practice || swipedHere) swiped();
    else replaceCurrent({ kind: 'card', card: it.card });
    setCanUndo(false);
    sendCheck(it, null);
  };

  // The tutorial's last step: Undo brings the practice card back, on its front. Nothing was sent, so nothing is asked.
  function endTutorial() {
    setPracticeGone(false);
    setFlippedId(null);
    setStep(0);
    startOver();
  }

  async function undo() {
    if (step) return step === 5 ? endTutorial() : undefined;
    if (undoing.current) return; // two taps in one frame (or a held key) take back one swipe
    undoing.current = true;
    setCanUndo(false);
    try {
      await savesDone(); // the server takes back its last swipe, so ours must be there first
      const before = await api.undoSwipe();
      if (!live.current) return;
      undone(before);
      setPicked(null); // a check that comes back has no answer
      setStreak(null);
      startOver();
    } catch {
      // Nothing to take back (or no connection): the round stays as it is.
    } finally {
      undoing.current = false;
    }
  }

  // A button (or key) answers the card it was drawn with. A second tap that lands before the screen moved on would
  // otherwise answer the next card, which the learner never saw.
  const shownId = card?.id;
  const press = (direction: Direction) => {
    const round = getRound();
    const now = round.items[round.index];
    if (!now || now.kind !== 'card' || now.card.id !== shownId) return;
    commit(direction, true);
  };
  const onStreak = streak !== null;
  const left = Math.max(0, items.length - index);
  // "10 words left" counts words only (Figma O12a: 10, in a round of 10 words and 2 quick checks). A check is a
  // test of a word, not one more word. While something is on screen the line never says 0.
  const wordsLeft = Math.max(item ? 1 : 0, items.slice(index).filter((it) => it.kind === 'card').length);
  const choiceOn = (it: RoundItem) => (it.kind === 'check' && picked?.id === it.check.id ? picked.choice : null);
  // A real keyboard (the web app): Space flips, the arrows answer, Backspace takes the last swipe back.
  useRoundKeys((action) => {
    if (step) return; // the tutorial is taught by touch
    if (action === 'undo') return canUndo ? void undo() : undefined;
    if (onStreak) return setStreak(null);
    if (!card) return;
    if (action === 'flip') setFlippedId((id) => (id === card.id ? null : card.id));
    else press(KEY_MOVE[action]);
  });
  // The stack, bottom to top: the next item, the item to read, the items that are leaving.
  // While the practice card is away (tutorial, step 5) the next item waits under it and cannot be touched.
  const stack: { key: string; item: RoundItem; role: CardRole; flipped: boolean; picked: number | null; sentOff: Direction | null }[] = [];
  if (next) stack.push({ key: keyOf(index + 1, next), item: next, role: 'under', flipped: false, picked: null, sentOff: null });
  if (item && !practiceGone) stack.push({ key: keyOf(index, item), item, role: onStreak ? 'under' : 'top', flipped: card ? flippedId === card.id : false, picked: choiceOn(item), sentOff: null });
  for (const l of leaving) stack.push({ ...l, role: 'leaving' });
  const flip = (id: string) => {
    if (step > 1) return; // the card stays on its back while the swipes are taught
    setFlippedId((now) => (now === id ? null : id));
    if (step === 1) setStep(2);
  };
  const showUndo = step ? step === 5 : canUndo;

  return (
    <GestureHandlerRootView testID={ROUND_TEST_ID} style={[styles.root, { paddingTop: insets.top, paddingBottom: inTab ? layout.tabBarClearance : Math.max(insets.bottom, space[16]) }]}>
      {/* iOS swipe-back would steal the Easy swipe (right). */}
      {inTab ? null : <Stack.Screen options={{ gestureEnabled: false }} />}
      <View style={styles.top}>
        {canClose ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => router.back()} style={styles.close}>
            <Icon name="close" color={colors.muted} />
          </Pressable>
        ) : null}
        <View style={styles.progress}>
          <View style={[styles.fill, { width: `${items.length ? (Math.min(index, items.length) / items.length) * 100 : 0}%` }]} />
        </View>
      </View>
      <View style={styles.leftRow}>
        <Text style={[type.caption, styles.muted]}>{t('review.round.left', { count: wordsLeft })}</Text>
        {/* Undo: a button under the progress bar, on the right (Figma O12e). In the tutorial's last step a green ring is around it. */}
        {showUndo ? (
          <View testID={step === 5 ? 'undo-ring' : undefined} style={[styles.undoRing, step === 5 && styles.undoRingOn]}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('review.round.undo')} onPress={() => void undo()} hitSlop={12} style={({ pressed }) => [styles.undo, pressed && styles.undoPressed]}>
              <Text style={[type.captionStrong, styles.ink]}>{t('review.round.undo')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <View style={styles.deck}>
        {card && !practiceGone ? (
          <View style={styles.chip}>
            <Icon name="deck" color={colors.text2} />
            {/* The deck's name follows the app's language, like the Decks tab and Review home. */}
            <LangText style={[type.captionStrong, styles.ink]}>{shownTitle({ title: card.deckTopic, titleTranslation: card.deckTitleTranslation })}</LangText>
          </View>
        ) : null}
        {/* The cards behind (Figma: Card stack, peek 1 and peek 2). */}
        {left > 2 ? <View style={[styles.peek, styles.peek2]} /> : null}
        {left > 1 ? <View style={[styles.peek, styles.peek1]} /> : null}
        {stack.map((s) =>
          s.item.kind === 'card' ? (
            <Flashcard
              key={s.key}
              card={s.item.card}
              role={s.role}
              flipped={s.flipped}
              sentOff={s.sentOff}
              gotItDays={gotItDays?.[s.item.card.stage] ?? null}
              lead={lead}
              onFlip={() => flip((s.item as RoundItem & { kind: 'card' }).card.id)}
              canSwipe={!s.item.card.lookOnly && step !== 1}
              only={step ? STEP_MOVE[step] : null}
              onSwipe={(direction) => commit(direction, false)}
              onUseIt={() => {
                if (step) return; // everything but the step's move is off in the tutorial
                if (inTab) leftForUseIt();
                router.push(`/use-it/${(s.item as RoundItem & { kind: 'card' }).card.id}`);
              }}
            />
          ) : (
            <QuickCheckCard
              key={s.key}
              check={s.item.check}
              role={s.role}
              picked={s.picked}
              sentOff={s.sentOff}
              lead={lead}
              onPick={(choice) => pick(s.item as CheckItem, choice)}
              onSkip={() => skip(s.item as CheckItem, false)}
              onGoOn={() => void checkLeaves(s.item, s.picked, 'got_it')}
            />
          ),
        )}
        {step && step < 5 ? <TutorialHint step={step} onMove={(direction) => commit(direction, true)} /> : null}
        {onStreak ? <StreakCard days={streak} onDone={() => setStreak(null)} /> : null}
      </View>

      {failed ? <Text style={[type.caption, styles.failed]}>{t('review.round.saveFailed')}</Text> : null}
      {/* Under the card: the three answers of a word card, or the one line of a quick check. Nothing while the
          streak card shows, and nothing in the tutorial (its panel is there). */}
      <View style={[styles.actions, card?.lookOnly && styles.actionsNext, check && styles.actionsCheck]}>
        {onStreak || step || !item ? null : check ? (
          picked?.id !== check.id ? (
            // Any swipe skips a quick check. The line is also the button for it (a screen reader cannot swipe a card).
            <Pressable accessibilityRole="button" accessibilityLabel={t('review.check.skip')} onPress={() => skip(item as CheckItem, true)} style={styles.checkLine}>
              <Text style={[type.label, styles.muted]}>{t('review.check.skipHint')}</Text>
            </Pressable>
          ) : picked.choice === check.answer ? (
            <Text style={[type.label, styles.muted]}>{t('review.check.nextSoon')}</Text>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel={t('review.check.goOn')} onPress={() => void checkLeaves(item, picked.choice, 'got_it')} style={styles.checkLine}>
              <Text style={[type.label, styles.muted]}>{t('review.check.tapOn')}</Text>
            </Pressable>
          )
        ) : card?.lookOnly ? (
          // The word tapped on the widget is not due today: it can be looked at (flip, speaker, Make a sentence), not swiped.
          <Action
            label={t('review.round.next')}
            icon="right"
            color={colors.greenText}
            iconLast
            onPress={() => {
              setCanUndo(false);
              setFlippedId(null);
              advance();
            }}
          />
        ) : (
          <>
            <Action label={t('review.action.hard')} icon="left" color={colors.hard} onPress={() => press('hard')} />
            <Action label={t('review.action.tooEasy')} icon="up" color={colors.greenText} onPress={() => press('too_easy')} />
            <Action label={t('review.action.gotIt')} icon="right" color={colors.easy} onPress={() => press('got_it')} iconLast />
          </>
        )}
      </View>
      {/* A wide browser window: the keys are named under the card. Nothing on the phone. */}
      {onStreak || step || !card ? null : <KeyHints />}
      {step ? <TutorialPanel step={step} bottomInset={insets.bottom} /> : null}
    </GestureHandlerRootView>
  );
}

// The streak card (Figma A7): on top of the stack; a tap or a swipe in any direction goes on.
function StreakCard({ days, onDone }: { days: number; onDone(): void }) {
  const t = useT();
  const lead = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const { pan, cardStyle } = useSwipe({ enabled: true, lead, onSwipe: () => (timer.current = setTimeout(onDone, cardTokens.flyMs)) });
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.streakCard, cardStyle]}>
        <Pressable testID="streak-card" accessible={false} onPress={onDone} style={styles.streak}>
          <Kai state="streak" size={168} />
          <Text style={[type.display, styles.green]}>{days}</Text>
          <Text style={[type.headline, styles.ink]}>{t('review.streak.title')}</Text>
          <Text style={[type.callout, styles.muted, styles.streakLine]}>{t('review.streak.line', { n: days })}</Text>
          <Text style={[type.label, styles.muted, styles.tap]}>{t('review.streak.continue')}</Text>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

function Action({ label, icon, color, onPress, iconLast = false }: { label: string; icon: IconName; color: string; onPress(): void; iconLast?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.action, iconLast && styles.actionReverse]}>
      <Icon name={icon} color={color} />
      <Text style={[type.label, { color }]}>{label.toUpperCase()}</Text>
    </Pressable>
  );
}

const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: layout.sideMargin },
  top: { height: roundFrame.bar, flexDirection: 'row', alignItems: 'center', gap: space[8] },
  close: { width: space[32], height: space[32], alignItems: 'center', justifyContent: 'center', marginLeft: -space[8] },
  leftRow: { height: roundFrame.bar, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 3 },
  undoRing: { padding: 3, borderRadius: radius.pill, borderWidth: 3, borderColor: 'transparent', marginRight: -6 },
  undoRingOn: { borderColor: colors.button },
  undo: { height: space[32], justifyContent: 'center', paddingHorizontal: space[16], borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  undoPressed: { backgroundColor: colors.chip },
  actionsCheck: { justifyContent: 'center' },
  checkLine: { height: layout.minTapTarget, justifyContent: 'center', paddingHorizontal: space[16] },
  progress: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.divider, overflow: 'hidden' },
  fill: { height: 4, minWidth: 6, borderRadius: 2, backgroundColor: colors.button },
  deck: { flex: 1, marginTop: roundFrame.cardTop, marginBottom: roundFrame.cardBottom },
  chip: { position: 'absolute', top: roundFrame.chipTop, left: roundFrame.chipLeft, zIndex: 2, height: roundFrame.chipHeight, flexDirection: 'row', alignItems: 'center', gap: space[8], paddingHorizontal: space[12], borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.chip },
  peek: { position: 'absolute', top: 0, bottom: 0, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  peek1: { left: cardTokens.peek, right: cardTokens.peek, bottom: -cardTokens.peek },
  peek2: { left: cardTokens.peek * 2, right: cardTokens.peek * 2, bottom: -cardTokens.peek * 2 },
  streakCard: { ...FILL, borderRadius: radius.card, backgroundColor: colors.surface, ...lift, shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  streak: { flex: 1, padding: space[24], alignItems: 'center', justifyContent: 'center', gap: space[8] },
  streakLine: { textAlign: 'center', maxWidth: 240 },
  tap: { position: 'absolute', bottom: space[24] },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  green: { color: colors.greenText },
  failed: { color: colors.hard, textAlign: 'center' },
  actions: { minHeight: roundFrame.actions, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actionsNext: { justifyContent: 'flex-end' },
  action: { height: layout.minTapTarget, flexDirection: 'row', alignItems: 'center', gap: space[8] },
  actionReverse: { flexDirection: 'row-reverse' },
});
