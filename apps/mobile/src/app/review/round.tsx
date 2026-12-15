import { Stack, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/app-text';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Direction, ReviewCard } from '@/api/client';
import { api } from '@/auth/boot';
import { Icon } from '@/components/icon';
import { Waiting } from '@/components/load-state';
import { useT } from '@/i18n';
import { shownTitle } from '@/i18n/app-language';
import { play, prepareSounds, tap, tapRoll } from '@/feel';
import { useBlockBack } from '@/platform/back';
import { CONFETTI_MS, Confetti, partyMs, RoundConfetti, type PartyKind } from '@/review/confetti';
import { isTutorial, takeTutorial, useTutorialRoute } from '@/review/first-round';
import { KeyHints } from '@/platform/key-hints';
import { CARDS_WAIT_MS, EXTRA_WAIT_MS, inTime, ROUND_WAIT_MS } from '@/platform/in-time';
import { NoRound } from '@/platform/no-round';
import { ROUND_TEST_ID, useRoundKeys } from '@/platform/round-keys';
import { Flashcard, preloadPictures, type CardRole } from '@/review/flashcard';
import { roundFrame } from '@/review/frame';
import { isIntroDone, markIntroDone } from '@/review/intro';
import { startKaiWord } from '@/kai-tab/start';
import { RoundTop, UndoButton } from '@/review/round-top';
import { sayWord } from '@/review/speak';
import { keepVoicesAhead } from '@/review/voice-files';
import { loadWordSound, useWordSound } from '@/review/word-sound';
import type { SentenceState } from '@/review/practice-cards';
import { QuickCheckCard } from '@/review/quick-check';
import { SkipHint } from '@/review/skip-hint';
import { useSoundState } from '@/review/sound-state';
import { EndCard, endCardsOf } from '@/practice/end-cards';
import { makeSessionEnd } from '@/practice/session-end';
import { endSession, goalSecondsOf, practiceState, practiceTouch, sessionSecondsOf, usePractice, usePracticeWait } from '@/practice/session';
import { AHEAD_AT, askAhead, takeNext } from '@/practice/stream';
import { advance, cameBack, getRound, onRoundChange, practiceLater, putBack, record, recordAfter, replaceCurrent, setOpenInTab, setPhase, swiped, undone, unrecord, useRound } from '@/review/round-store';
import { saveCheck, saveSwipe, savesDone } from '@/review/saver';
import { NO_PULL, SwipeTint, useHintColor, type Pull } from '@/review/swipe-tint';
import { GROW_NOTE_MS, GrowNote } from '@/review/grow-note';
import { grewTo, isNewWord } from '@/review/growth';
import { TOO_EASY_NOTE_MS, TooEasyNote } from '@/review/too-easy-note';
import { kaiHintDue, markKaiHintShown } from '@/review/kai-hint';
import { nudgeOf } from '@/review/nudge';
import { noteTutorialStep } from '@/analytics/tutorial';
import { LTR } from '@/platform/left-to-right';
import { KaiButtonCoach, STEP_MOVE, TutorialDots, TutorialLayer, UndoWaves, type TutorialStep } from '@/review/tutorial';
import { itemId, type CheckItem, type RoundItem } from '@/review/types';
import { labelFontFor } from '@/theme/script-font';
import { card as cardTokens, colors, green, layout, radius, space, terra, type } from '@/theme/theme';
import { syncWidget } from '@/widgets/sync';

// How long a card that left stays drawn (its flight off the screen, with a little room).
const LEAVE_MS = 450;
const PRELOAD_AHEAD = 4; // how many next items get their picture loaded ahead
// Build 12 (Hamid, 2026-12-09, item 103): after an answer the practice stays about 1 s on the result, then goes on by
// itself. A wrong answer stays a little longer: the right answer is there to read. Not Make a sentence.
export const RESULT_MS = 1000;
export const RESULT_WRONG_MS = 1500;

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
//
// Round 4 (docs/v2/round-4.md, A1 to A4): a round is 10 to 15 items and ends with the round card (Figma RC1 to RC4b),
// in the card's place, with confetti. A swipe or a tap on it calls `onGoOn` (the tab decides what comes next). At the top
// only the progress bar of this round: no "N words left". The mid-round streak card is gone (the streak is on the
// round card). `onDone`: the round is done and saved, before its round card is made.
//
// b20-practice-minutes (2B; it replaces round 4's rounds and round card): one stream of items with the practice clock on
// top. With 3 items left the next answer is asked ahead (src/practice/stream.ts); past the last item it joins at once.
// Nothing more: `onEmpty` (the tab says why). The clock runs on every screen while the learner is active (Hamid,
// 2026-12-13; src/practice/activity.tsx at the app's root), so it is not started here. When the learner's minutes are reached the card on screen is finished first, then
// the end cards (src/practice/end-cards.tsx) come in the card's place; after the last one `onGoOn` (Kai's message, the
// widget card, the practice more page). The very first session (full screen) ends on the Day 1 card in the tab.
// `onDone`: a server answer was used up (the widget gets its new hard words).
// `inFront`: false while another tab covers the round; its waits do not hold the practice clock then.
export default function RoundScreen({ inTab = false, inFront = true, onDone, onGoOn, onEmpty }: { inTab?: boolean; inFront?: boolean; onDone?: () => void; onGoOn?: () => void; onEmpty?: (why: 'soon' | 'allDone' | 'failed') => void }) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { items, index, phase, end } = useRound();
  const atEnd = phase === 'end' && !!end;
  // b20: the clock runs while a card of the stream shows (and the tab is open, and the app is in front).
  const prac = usePractice();
  const playing = prac.stage === 'play' && phase === 'round';
  // The goal: the card on screen is finished first (`goalAt` = its place); the end cards come after its swipe or answer.
  const hit = playing && sessionSecondsOf(prac) >= goalSecondsOf(prac);
  const [goalAt, setGoalAt] = useState<number | null>(null);
  const [ended, setEnded] = useState(false); // the end cards are being made
  // Hamid, 2026-12-15 ("don't jump out"): that card was the last one. While the end cards are made (the saves, the streak:
  // seconds on a weak connection) no new card comes up, else it would be taken away while the learner reads it.
  const closing = phase === 'round' && (ended || (goalAt !== null && index > goalAt));
  const item = closing ? undefined : items[index];
  const next = closing ? undefined : items[index + 1];
  const card = item?.kind === 'card' ? item.card : undefined;
  const check = item?.kind === 'check' ? item.check : undefined;
  useBlockBack(item !== undefined || closing); // Android: Back (and the edge swipe that is Back) does not leave a round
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
  // Make a sentence (V3 batch 3): the sentence sent for the check on screen and Kai's verdict.
  const [sentence, setSentence] = useState<{ id: string; state: NonNullable<SentenceState> } | null>(null);
  // The tutorial's step (0 = no tutorial). `practiceGone`: the practice card flew off in step 4 and waits for Undo.
  const asked = useTutorialRoute();
  // The tutorial is taught on a word card, in the full-screen round only.
  const [withTutorial] = useState(() => !inTab && (asked || isTutorial()) && getRound().items[0]?.kind === 'card');
  const [step, setStep] = useState<TutorialStep | 0>(withTutorial ? 1 : 0);
  useEffect(() => noteTutorialStep(step), [step]); // analytics: each step shown and done (src/analytics/tutorial.ts)
  const [practice, setPractice] = useState(0);
  const [practiceGone, setPracticeGone] = useState(false);
  // The Kai button's coach (build 18, item 117): the first time the back of a card shows its round Kai button, once
  // per install. Only inside the Review tab (the first round has no Kai button, so never during the swipe lesson).
  // `kaiCoach` = the card it shows on; it goes when that card is turned back or leaves.
  const [kaiCoach, setKaiCoach] = useState<string | null>(null);
  const backId = inTab && !step && card && flippedId === card.id ? card.id : null;
  useEffect(() => {
    if (!backId) return;
    let on = true;
    void kaiHintDue().then((due) => {
      if (!on || !due) return;
      markKaiHintShown();
      setKaiCoach(backId);
    });
    return () => {
      on = false;
    };
  }, [backId]);
  const coachOn = kaiCoach !== null && kaiCoach === backId;
  // The round card's confetti (A3): once, when the card first comes. A round card that opens again has none.
  const [party, setParty] = useState<{ kind: PartyKind; n: number } | null>(null);
  // A right quick-check answer: confetti over the whole screen (round 5, part C). The number starts a new burst.
  const [burst, setBurst] = useState(0);
  // A swipe up (Too easy): a short note says it worked (walkthrough 2026-12-08). The number starts a new note.
  const [easyNote, setEasyNote] = useState(0);
  // SRS and growth: the word that just moved up a stage, for the small grow note (`n` restarts it for the next word).
  const [grown, setGrown] = useState<{ n: number; word: string; stage: number } | null>(null);
  const grownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const grew = useCallback((word: string, stage: number) => {
    setGrown((now) => ({ n: (now?.n ?? 0) + 1, word, stage }));
    if (grownTimer.current) clearTimeout(grownTimer.current);
    grownTimer.current = setTimeout(() => setGrown(null), GROW_NOTE_MS); // cleared when the screen leaves
  }, []);
  useEffect(() => () => void (grownTimer.current && clearTimeout(grownTimer.current)), []);
  const easyNoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The answered check that goes on by itself (item 103).
  const goOnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    prepareSounds(); // so the first sound of the round has no delay
    return () => {
      if (burstTimer.current) clearTimeout(burstTimer.current);
      if (goOnTimer.current) clearTimeout(goOnTimer.current);
    };
  }, []);
  // The full-screen round has a Close button, except in the very first round (the onboarding practice, Figma O12).
  const [canClose, setCanClose] = useState(false);
  const undoing = useRef(false);
  const [undoWaits, setUndoWaits] = useState(false); // Undo asks the server
  const live = useRef(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // How far the top card is dragged (0..1), shared with the card under it.
  const lead = useSharedValue(0);
  // V3 R3–R5: how far the top word card is pulled toward each answer (the tint behind, the gray hints).
  const pull = useSharedValue<Pull>(NO_PULL);
  // The speaker in the top bar (V3): on = every card says its word as it shows (build 12 feedback, items 88 and 89:
  // never the word of the card that left).
  const [sound, setSound] = useWordSound();
  // The item on top, by name. The tutorial's steps show the same card again: it is said once. Undo brings a card back:
  // it is said again.
  const shownKey = item && !practiceGone && !atEnd ? `${era}:${index}:${itemId(item)}` : null;
  useEffect(() => {
    if (!shownKey) return;
    let on = true;
    // The saved choice is read first, so a learner who turned the sound off never hears the first card.
    void loadWordSound().then((soundOn) => {
      const round = getRound();
      const it = round.items[round.index];
      if (!on || !soundOn || !it) return;
      // Fill the gap: the word is the answer, so it is not said. Spell it says its own word (it is heard with the
      // speaker off too: the word is the question).
      if (it.kind === 'check' && (it.check.type === 'gap' || it.check.type === 'spell')) return;
      sayWord(it.card.word, it.card.voiceUrl);
    });
    return () => {
      on = false;
    };
  }, [shownKey]);

  useEffect(() => {
    live.current = true;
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

  if (!hit && goalAt !== null) setGoalAt(null);
  else if (hit && goalAt === null) setGoalAt(item ? index : -1);
  const ending = useRef(false);
  const finish = useCallback(async () => {
    if (ending.current) return;
    ending.current = true;
    setEnded(true);
    try {
      await inTime(savesDone, EXTRA_WAIT_MS).catch(() => {}); // the end cards show what the saves said (so far)
      const firstToday = practiceState().goals === 0;
      const dayOne = !inTab;
      endSession();
      const made = await makeSessionEnd({ firstToday, dayOne });
      if (!live.current && inTab) return;
      setPhase('end', made);
      if (inTab) return;
      // The very first session (full screen) ends on its Day 1 card in the Review tab.
      void syncWidget();
      setOpenInTab(true);
      void markIntroDone().then(() => live.current && router.replace('/(tabs)/review'));
    } finally {
      ending.current = false;
      if (live.current) setEnded(false);
    }
  }, [inTab, router]);
  useEffect(() => {
    if (goalAt === null || step || phase !== 'round') return;
    if (index > goalAt || !item) void finish();
  }, [goalAt, index, item, step, phase, finish]);
  // The stream: the next answer is asked with 3 items left, and joins when the last one is answered and saved.
  const left0 = items.length - index;
  useEffect(() => {
    if (phase === 'round' && !step && items.length > 0 && left0 <= AHEAD_AT) askAhead();
  }, [phase, step, items.length, left0]);
  const past = phase === 'round' && !hit && items.length > 0 && index >= items.length && pending === 0;
  useEffect(() => {
    if (!past) return;
    let on = true;
    void savesDone().then(async () => {
      const now = getRound();
      if (!on || now.index < now.items.length || now.phase !== 'round') return;
      onDone?.();
      const got = await takeNext(() => live.current);
      if (!live.current || got === 'more') return;
      if (inTab) return onEmpty?.(got);
      // The first session ran out before its goal: the Review tab says why.
      void markIntroDone().then(() => live.current && router.replace('/(tabs)/review'));
    });
    return () => {
      on = false;
    };
  }, [past, onDone, onEmpty, inTab, router]);
  // The round card came: its confetti once, with a medium tap and a short chime (a big celebration: a success tap and the
  // longer chime; round 5, part B). Marked at once, so the same card
  // after a restart has none; the confetti stays drawn for its 1.5 s.
  const partyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const celebrate = () => {
      const { phase: now, end: card } = getRound();
      // A full-screen round moves to the Review tab at once: the tab's screen celebrates its card (found on the simulator).
      if (!inTab || !live.current || now !== 'end' || !card || card.celebrated) return;
      // Build 12 (items 91, 97): the streak card and the Day 1 card get the long confetti with the celebration sound
      // and a roll of taps. The confetti plays its own sound, so it is never silent.
      // b20: the celebration card. The day's first goal (and the Day 1 card) gets the streak confetti; "4 more" the normal one.
      if (card.card !== 0) return;
      const kind: PartyKind = card.dayOne || card.streakFrom != null ? 'streak' : card.extra ? 'round' : 'big';
      setParty((p) => ({ kind, n: (p?.n ?? 0) + 1 }));
      if (kind === 'streak') tapRoll();
      else tap(kind === 'big' ? 'success' : 'medium');
      setPhase('end', { ...card, celebrated: true });
      if (partyTimer.current) clearTimeout(partyTimer.current);
      partyTimer.current = setTimeout(() => live.current && setParty(null), partyMs(kind) + 100);
    };
    queueMicrotask(celebrate); // a round card that came before this screen (the first round, opened full screen)
    return onRoundChange(celebrate);
  }, [inTab]);
  useEffect(() => () => void (partyTimer.current && clearTimeout(partyTimer.current)), []);
  useEffect(() => () => void (easyNoteTimer.current && clearTimeout(easyNoteTimer.current)), []);

  // The end cards: a swipe or a tap shows the next one; after the last, the tab goes on (Kai's message, the widget card,
  // the practice more page).
  const goOn = useCallback(() => {
    const { end: now } = getRound();
    if (now && now.card < endCardsOf(now).length - 1) return setPhase('end', { ...now, card: now.card + 1 });
    onGoOn?.(); // at once: the card has left, so the tab shows its waiting plant while it asks what comes next
  }, [onGoOn]);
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
      unrecord(itemId(it)); // the round card does not count it
      setPicked(null);
      setFailed(now.phase === 'round'); // the end cards have nothing to try again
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
        tap('light');
        leave(key, current, true, null, byButton ? direction : null);
        setPractice((n) => n + 1);
        if (step === 4) setPracticeGone(true);
        setStep((step + 1) as TutorialStep);
        return;
      }
      tap('light'); // a swipe: a light tap
      if (direction === 'too_easy') {
        setEasyNote((n) => n + 1);
        if (easyNoteTimer.current) clearTimeout(easyNoteTimer.current);
        easyNoteTimer.current = setTimeout(() => live.current && setEasyNote(0), TOO_EASY_NOTE_MS);
      }
      leave(key, current, flippedId === current.card.id, null, byButton ? direction : null);
      record({ key: itemId(current), cardId: current.card.id, kind: isNewWord(current.card) ? 'new' : 'review', word: current.card.word, before: { stage: current.card.stage, planted: current.card.planted }, ...(direction === 'too_easy' ? { easy: true } : {}) });
      swiped();
      setFailed(false);
      setCanUndo(true);
      setPending((n) => n + 1);
      void saveSwipe(current.card.id, direction).then((result) => {
        if (!live.current) return;
        setPending((n) => n - 1);
        if (!result) notSaved(current);
        else if (result !== 'saved') {
          recordAfter(itemId(current), { stage: result.stage, planted: result.planted, known: result.known });
          if (result.again) cameBack({ ...current.card, stage: result.stage });
          // SRS and growth: the word was remembered after its wait and moved up one stage.
          const to = direction === 'got_it' ? grewTo(current.card, result) : null;
          if (to !== null) grew(current.card.word, to);
          // Round 3, part G: a Got it word comes back later in this round as a practice check.
          if (result.practiceLater) practiceLater(result.practiceLater, current.card.id);
        }
      });
    },
    [era, practice, step, flippedId, leave, notSaved, grew],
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
  // The newest `checkLeaves`, for the timer that goes on by itself (it must not keep an old round in its hands).
  const leaves = useRef(checkLeaves);
  useEffect(() => {
    leaves.current = checkLeaves;
  }, [checkLeaves]);
  // The server hears the answer (or the skip) in the background, in order with the swipes.
  const sendCheck = useCallback(
    (it: CheckItem, choice: number | null, text?: string) => {
      setFailed(false);
      setPending((n) => n + 1);
      void saveCheck(it.check.id, choice, text).then((result) => {
        if (!live.current) return;
        setPending((n) => n - 1);
        if (!result) notSaved(it);
        else if (result !== 'saved' && choice !== null && result.stage !== undefined) {
          recordAfter(itemId(it), { stage: result.stage, planted: it.card.planted });
          const to = grewTo(it.card, { stage: result.stage });
          if (to !== null) grew(it.card.word, to);
        }
      });
    },
    [notSaved, grew],
  );
  // The answer is on the card: marks, sound and the round card's count.
  const answered = (it: CheckItem, choice: number) => {
    setPicked({ id: it.check.id, choice });
    record({ key: itemId(it), cardId: it.check.cardId, kind: 'practice', right: choice === it.check.answer, word: it.card.word, before: { stage: it.card.stage, planted: it.card.planted } });
    setCanUndo(false); // Undo comes back when this check has left: it then takes back this answer
    if (choice === it.check.answer) {
      tap('success');
      setBurst((n) => n + 1); // the confetti plays the `right` sound itself (build 12, item 91)
      if (burstTimer.current) clearTimeout(burstTimer.current);
      burstTimer.current = setTimeout(() => live.current && setBurst(0), CONFETTI_MS + 100);
    } else {
      tap('warning'); // a wrong answer: a soft warning and two gentle low notes (build 12, item 90)
      play('wrong');
    }
    // Build 12 (Hamid, 2026-12-09, item 103; it was "the check stays until the learner swipes"): the result stays about
    // 1 s, then the check goes on by itself. A tap or a swipe goes on sooner (`checkLeaves` lets it leave only once).
    // Make a sentence waits for the learner: Kai's words are there to read.
    if (goOnTimer.current) clearTimeout(goOnTimer.current);
    if (it.check.type !== 'sentence') goOnTimer.current = setTimeout(() => live.current && leaves.current(it, choice, 'got_it'), choice === it.check.answer ? RESULT_MS : RESULT_WRONG_MS);
  };
  const pick = (it: CheckItem, choice: number, text?: string) => {
    if (picked?.id === it.check.id) return;
    answered(it, choice);
    sendCheck(it, choice, text);
  };
  // Make a sentence: Kai's verdict needs the server's answer before the card can show it. A failed call keeps the
  // sentence, so the learner can send it again; nothing changed on the server.
  const askSentence = (it: CheckItem, text: string) => {
    const id = it.check.id;
    if (picked?.id === id || (sentence?.id === id && sentence.state.state === 'waiting')) return;
    setSentence({ id, state: { state: 'waiting', text } });
    setFailed(false);
    setPending((n) => n + 1);
    void saveCheck(id, 0, text).then((result) => {
      if (!live.current) return;
      setPending((n) => n - 1);
      const round = getRound();
      const current = round.items[round.index];
      if (!current || itemId(current) !== itemId(it)) return; // skipped while Kai was reading it
      if (!result) {
        setSentence({ id, state: { state: 'failed', text } });
        return;
      }
      const feedback = result === 'saved' ? null : (result.feedback ?? null);
      setSentence({ id, state: { state: 'done', text, feedback } });
      answered(it, !feedback || feedback.good ? it.check.answer : it.check.answer + 1);
    });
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
    setUndoWaits(true);
    setCanUndo(false);
    if (goOnTimer.current) clearTimeout(goOnTimer.current);
    try {
      await inTime(savesDone, CARDS_WAIT_MS); // the server takes back its last swipe, so ours must be there first
      const before = await api.undoSwipe(); // its own limit: src/api/limits.ts
      if (!live.current) return;
      undone(before);
      setEasyNote(0); // the Too easy swipe was taken back
      setPicked(null); // a check that comes back has no answer
      setSentence(null);
      startOver();
    } catch {
      // Nothing to take back (or no connection): the round stays as it is.
    } finally {
      undoing.current = false;
      if (live.current) setUndoWaits(false);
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
  const left = Math.max(0, items.length - index);
  const choiceOn = (it: RoundItem) => (it.kind === 'check' && picked?.id === it.check.id ? picked.choice : null);
  // A real keyboard (the web app): Space flips, the arrows answer, Backspace takes the last swipe back.
  useRoundKeys((action) => {
    practiceTouch(); // a key is a touch for the clock
    if (step) return; // the tutorial is taught by touch
    if (atEnd) return action === 'undo' ? undefined : goOn();
    if (action === 'undo') return canUndo && !closing ? void undo() : undefined;
    if (!card) return;
    if (action === 'flip') setFlippedId((id) => (id === card.id ? null : card.id));
    else press(KEY_MOVE[action]);
  });
  // The stack, bottom to top: the next item, the item to read, the items that are leaving.
  // While the practice card is away (tutorial, step 5) the next item waits under it and cannot be touched.
  const stack: { key: string; item: RoundItem; role: CardRole; flipped: boolean; picked: number | null; sentOff: Direction | null }[] = [];
  if (next && !atEnd) stack.push({ key: keyOf(index + 1, next), item: next, role: 'under', flipped: false, picked: null, sentOff: null });
  if (item && !practiceGone && !atEnd) stack.push({ key: keyOf(index, item), item, role: 'top', flipped: card ? flippedId === card.id : false, picked: choiceOn(item), sentOff: null });
  for (const l of leaving) stack.push({ ...l, role: 'leaving' });
  const flip = (id: string) => {
    if (step > 1) return; // the card stays on its back while the swipes are taught
    tap('light'); // build 12 (item 90): the card turns with a light tap and a paper knock
    play('flip');
    setFlippedId((now) => (now === id ? null : id));
    if (step === 1) setStep(2);
  };
  const showUndo = step ? step === 5 : canUndo && !atEnd && !closing;
  // Past the last item, before the round card: the swipes are being saved and the card is made. A calm waiting card
  // holds the place, so the screen is never blank (batch 0, 2026-12-08).
  const waiting = !step && phase === 'round' && !atEnd && items.length > 0 && (closing || index >= items.length);
  // Hamid, 2026-12-15: a wait never takes from the learner's time. The clock stands still while the next cards, the sound
  // of the word on screen, Kai's verdict on a sentence, or Undo is on its way.
  const soundWaits = useSoundState(item?.card.word ?? '') === 'loading' && item !== undefined;
  const verdictWaits = check !== undefined && sentence?.id === check.id && sentence.state.state === 'waiting';
  usePracticeWait(inFront && (waiting || undoWaits || (!atEnd && (soundWaits || verdictWaits))));
  // The wait ends (2026-12-15, a tester on weak 4G): saves or next cards that hang give the tab's message and Try again.
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      if (inTab) return onEmpty?.('failed');
      void markIntroDone().then(() => live.current && router.replace('/(tabs)/review')); // the first session: the tab says it
    }, ROUND_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting, inTab, onEmpty, router]);
  // The pictures of the next few items are loaded ahead, so a card never waits for its picture.
  const ahead = items
    .slice(index + 1, index + 1 + PRELOAD_AHEAD)
    .map((it) => (it.card as ReviewCard & { imageUrl?: string | null }).imageUrl)
    .join(' ');
  useEffect(() => preloadPictures(ahead.split(' ')), [ahead]);
  // Their sounds too (2026-12-15): on a weak connection a word is heard at once when its card comes.
  const soundsAhead = items
    .slice(index + 1, index + 1 + PRELOAD_AHEAD)
    .map((it) => it.card.voiceUrl)
    .join(' ');
  useEffect(() => keepVoicesAhead(soundsAhead.split(' ')), [soundsAhead]);

  // A browser reloaded the full-screen round (the first one): its items lived in memory and are gone. Review starts
  // the round again; an empty screen with no way on would look broken (found by the web test `edges`, 2026-12-08).
  if (!inTab && Platform.OS === 'web' && items.length === 0 && !end) return <NoRound />;

  return (
    <GestureHandlerRootView testID={ROUND_TEST_ID} style={[styles.root, { paddingTop: insets.top + space[4], paddingBottom: inTab ? layout.tabBarClearance : Math.max(insets.bottom, space[16]) }]}>
      {/* iOS swipe-back would steal the Easy swipe (right). */}
      {inTab ? null : <Stack.Screen options={{ gestureEnabled: false }} />}
      <SwipeTint pull={pull} />
      <RoundTop
        close={
          canClose ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => router.back()} style={styles.close}>
              <Icon name="close" color={colors.muted} />
            </Pressable>
          ) : null
        }
        undo={
          showUndo ? (
            // In the tutorial's last step waves ripple out from it (Figma T5).
            step === 5 ? (
              <UndoWaves>
                <UndoButton label={t('review.round.undo')} onPress={() => void undo()} />
              </UndoWaves>
            ) : (
              <UndoButton label={t('review.round.undo')} onPress={() => void undo()} />
            )
          ) : null
        }
        // A check carries its word's card: its deck link shows too (Figma PR1 to PR4).
        deck={item && !practiceGone ? { id: item.card.deckId, name: shownTitle({ title: item.card.deckTopic, titleTranslation: item.card.deckTitleTranslation }) } : null}
        onDeck={(id) => router.push(`/deck/${id}`)}
        sound={sound}
        onSound={setSound}
        bare={atEnd}
      />

      <View style={styles.deck}>
        {/* The cards behind (Figma: Card stack, peek 1 and peek 2). The end cards show them too. */}
        {left > 2 || atEnd ? <View style={[styles.peek, styles.peek2]} /> : null}
        {left > 1 || atEnd ? <View style={[styles.peek, styles.peek1]} /> : null}
        {stack.map((s) =>
          s.item.kind === 'card' ? (
            <Flashcard
              key={s.key}
              card={s.item.card}
              role={s.role}
              flipped={s.flipped}
              sentOff={s.sentOff}
              lead={lead}
              pull={pull}
              onFlip={() => flip((s.item as RoundItem & { kind: 'card' }).card.id)}
              canSwipe={!s.item.card.lookOnly && step !== 1}
              only={step ? STEP_MOVE[step] : null}
              nudge={step ? nudgeOf(step) : null}
              onSwipe={(direction) => commit(direction, false)}
              kaiHint={coachOn && s.role === 'top'}
              // V3: the round Kai button opens the Kai tab; Kai knows this card. The round stays where it is. Only inside
              // the Review tab: the first round (full screen, onboarding) has no tabs to go to.
              onKai={
                inTab
                  ? () => {
                      const c = (s.item as RoundItem & { kind: 'card' }).card;
                      startKaiWord(c.id, c.word, { translation: c.translation, stage: c.stage });
                      router.navigate('/(tabs)/kai');
                    }
                  : undefined
              }
            />
          ) : (
            <QuickCheckCard
              key={s.key}
              check={s.item.check}
              card={s.item.card}
              role={s.role}
              picked={s.picked}
              sentOff={s.sentOff}
              lead={lead}
              pull={pull}
              sentence={sentence?.id === s.item.check.id ? sentence.state : null}
              onPick={(choice, text) => pick(s.item as CheckItem, choice, text)}
              onSentence={(text) => askSentence(s.item as CheckItem, text)}
              onSkip={() => skip(s.item as CheckItem, false)}
              onGoOn={() => void checkLeaves(s.item, s.picked, 'got_it')}
            />
          ),
        )}
        {step ? <TutorialLayer step={step} onMove={(direction) => commit(direction, true)} /> : null}
        {coachOn ? <KaiButtonCoach /> : null}
        {waiting ? (
          // The growing plant, not a small spinner: on a weak connection this card stays for seconds (2026-12-15).
          <View testID="round-waiting" style={styles.waiting}>
            <Waiting label={t('review.round.saving')} />
          </View>
        ) : null}
        {easyNote && !atEnd ? <TooEasyNote key={easyNote} /> : null}
        {grown && !easyNote && !atEnd ? <GrowNote key={grown.n} word={grown.word} stage={grown.stage} /> : null}
        {atEnd && end ? <EndCard key={end.card} end={end} onNext={goOn} /> : null}
      </View>

      {failed ? <Text style={[type.caption, styles.failed]}>{t('review.round.saveFailed')}</Text> : null}
      {/* Under the card: the three answers of a word card, or the one line of a quick check. Nothing while the
          round card shows. The tutorial keeps the three answers (Figma T1 to T5): in a step they take only its move. */}
      <View testID="round-answers" style={[styles.actions, card?.lookOnly && styles.actionsNext, (check || atEnd) && styles.actionsCheck]}>
        {atEnd || !item ? null : check ? (
          picked?.id !== check.id ? (
            // Any swipe skips a quick check. The line is also the button for it (a screen reader cannot swipe a card).
            <Pressable accessibilityRole="button" accessibilityLabel={t('review.check.skip')} onPress={() => skip(item as CheckItem, true)} style={styles.checkLine}>
              <SkipHint key={check.id} lead={lead} />
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel={t('review.check.goOn')} onPress={() => void checkLeaves(item, picked.choice, 'got_it')} style={styles.checkLine}>
              <Text style={[type.caption, styles.muted]}>{t('review.check.tapOn')}</Text>
            </Pressable>
          )
        ) : card?.lookOnly ? (
          // The word tapped on the widget is not due today: it can be looked at (flip, speaker, Make a sentence), not swiped.
          <Action
            label={t('review.round.next')}
            arrow="→"
            color={green.forest}
            arrowLast
            onPress={() => {
              setCanUndo(false);
              setFlippedId(null);
              advance();
            }}
          />
        ) : (
          <>
            <Action label={t('review.action.hard')} arrow="←" color={terra.deep} onPress={() => press('hard')} pull={pull} answer="hard" />
            <Action label={t('review.action.tooEasy')} arrow="↑" color={green.forest} onPress={() => press('too_easy')} pull={pull} answer="tooEasy" />
            <Action label={t('review.action.gotIt')} arrow="→" color={green.forest} onPress={() => press('got_it')} arrowLast pull={pull} answer="gotIt" />
          </>
        )}
      </View>
      {/* A wide browser window: the keys are named under the card. Nothing on the phone. */}
      {step || !card ? null : <KeyHints />}
      {/* The tutorial's five step dots, under the answers. Drawn over the bottom room, so the card does not move when they go. */}
      {step ? (
        <View style={[styles.dots, { bottom: Math.max(insets.bottom, space[16]) / 2 }]} pointerEvents="none">
          <TutorialDots step={step} />
        </View>
      ) : null}
      {party ? <RoundConfetti key={party.n} kind={party.kind} /> : null}
      {burst ? <Confetti key={burst} /> : null}
    </GestureHandlerRootView>
  );
}

// The swipe help under the card (V3, Figma R1: "← HARD · ↑ TOO EASY · GOT IT →", JetBrains Mono 12). Quiet text, and
// also a button for each answer (a screen reader cannot swipe a card).
function Action({ label, arrow, color, onPress, arrowLast = false, pull, answer }: { label: string; arrow: string; color: string; onPress(): void; arrowLast?: boolean; pull?: SharedValue<Pull>; answer?: keyof Pull }) {
  const text = arrowLast ? `${label.toUpperCase()} ${arrow}` : `${arrow} ${label.toUpperCase()}`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={styles.action}>
      {pull && answer ? <PulledText text={text} color={color} pull={pull} answer={answer} /> : <Text style={[type.label, { color }]}>{text}</Text>}
    </Pressable>
  );
}

// A hint that turns gray while the card is pulled toward another answer (Figma R3–R5).
function PulledText({ text, color, pull, answer }: { text: string; color: string; pull: SharedValue<Pull>; answer: keyof Pull }) {
  const colorStyle = useHintColor(pull, answer, color);
  // An Animated.Text skips the app's Text, so it takes the label font of its script itself (Persian hints, build 23).
  return <Animated.Text testID={`hint-${answer}`} style={[type.label, labelFontFor(text, type.label), colorStyle]}>{text}</Animated.Text>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas, paddingHorizontal: layout.sideMargin },
  close: { width: space[32], height: space[32], alignItems: 'center', justifyContent: 'center', marginLeft: -space[8] },
  actionsCheck: { justifyContent: 'center' },
  dots: { position: 'absolute', left: 0, right: 0 },
  checkLine: { height: layout.minTapTarget, justifyContent: 'center', paddingHorizontal: space[16] },
  deck: { flex: 1, marginTop: roundFrame.cardTop, marginBottom: roundFrame.cardBottom },
  waiting: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', borderRadius: radius.card, backgroundColor: colors.surface },
  peek: { position: 'absolute', top: 0, bottom: 0, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  peek1: { left: cardTokens.peek, right: cardTokens.peek, top: cardTokens.peek + 2, bottom: -cardTokens.peekDrop[0] },
  peek2: { left: cardTokens.peek * 2, right: cardTokens.peek * 2, top: (cardTokens.peek + 2) * 2, bottom: -cardTokens.peekDrop[1] },
  ink: { color: colors.text },
  muted: { color: colors.muted },
  failed: { color: colors.hard, textAlign: 'center' },
  // Hard is on the left and Got it on the right on every phone, as the swipes are (a Persian phone mirrors a plain row).
  actions: { minHeight: roundFrame.actions, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', ...LTR },
  actionsNext: { justifyContent: 'flex-end' },
  action: { height: layout.minTapTarget, justifyContent: 'center', paddingHorizontal: space[8] },
});
