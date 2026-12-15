import { useSyncExternalStore } from 'react';

import type { ReviewCard } from '@/api/client';
import type { EndWord } from '@/practice/end-words';
import type { Done, RoundInfo } from '@/review/rounds';
import { asItems, itemId, type Round, type RoundItem } from '@/review/types';

// Today's round: loaded by the Review tab, walked by the round screen, read by Make a sentence.
// A round is a list of items: word cards and quick checks (V2). `index` counts items.
// `cards` is the same list without the checks, for the parts that only read words.
// `added` = the last swipe put a copy of its card at the end (a first Hard), so an undo knows to take it out (by id).
// `source` (round 3, part B): where the round came from, so a round kept on the phone is read again from the same
// place after a restart: 'today' = `GET /v1/review`, 'next' = "Continue" (`POST /v1/review/next`).
export type RoundSource = 'today' | 'next';
// `later` (round 3, part G): word card id → the practice check its Got it swipe put later in the round, so Undo of
// that swipe takes the check out again (the server takes it back too).
//
// Round 4 (docs/v2/round-4.md, part A): the Review tab is an endless game of rounds of 10 to 15 items. `items` is the
// round on screen; `rest` are the items of the same server answer that wait for the next rounds (`startRounds` cuts
// them, `nextFromRest` opens the next piece). `info` is what the server said with that answer (a next round, new words
// used up, words being made). `log` is what the learner did in this round (the round card counts it).
// `phase`: where the tab is between rounds. 'round' = walking the round; 'end' = the round card (`end`); 'kaiOpen' =
// Kai has a message and the learner was sent to the Kai tab for it (build 18, item 114: back on Review the next round
// starts); 'widget' = the widget setup card on the empty stack, 'widgetOpen' = its how-to page was opened. Kept on the
// phone with the round (round-keeper.ts). 'kai' = Kai's message on the empty stack: no longer set (it was a screen of
// the Review tab before build 18); a round kept by an older build may still have it, and it is read as 'kaiOpen'.
//
// b20-practice-minutes (2B; it replaces the rounds of round 4): the learner sees one stream of cards. `items` grows with
// each server answer (`appendItems`); there is no cut and no round card. `phase` 'end' = the end cards after the goal
// (`end`, a `SessionEnd`); then Kai's message and the widget card as before; 'more' = the practice more page;
// 'done' = "See you tomorrow".
export type Phase = 'round' | 'end' | 'kai' | 'kaiOpen' | 'widget' | 'widgetOpen' | 'more' | 'done';
// The end cards of a session (specs/review/mobile): the celebration (card 0), the planted words and the watered words
// (left out when empty). `card` = the one on screen. `streakFrom`: the streak number counts up from it (the day's first
// goal). `extra`: a "Practice for N more minutes" session. `dayOne`: the first goal ever (the Day 1 card).
// `celebrated`: its confetti ran (the same card after a restart has none).
export type SessionEnd = { minutes: number; extra: boolean; dayOne?: boolean; streakDays: number | null; streakFrom: number | null; planted: EndWord[]; watered: EndWord[]; card: number; celebrated: boolean; stamp: string };
export type RoundEnd = SessionEnd;
type RoundState = {
  items: RoundItem[];
  cards: ReviewCard[];
  index: number;
  added?: boolean;
  source: RoundSource;
  later: Record<string, string>;
  rest: RoundItem[];
  info: RoundInfo;
  log: Done[];
  phase: Phase;
  end: RoundEnd | null;
};
let source: RoundSource = 'today';
let later: Record<string, string> = {};
let rest: RoundItem[] = [];
let info: RoundInfo = {};
let log: Done[] = [];
let phase: Phase = 'round';
let end: RoundEnd | null = null;
const make = (items: RoundItem[], index: number, added = false): RoundState => ({
  items,
  cards: items.flatMap((i) => (i.kind === 'card' ? [i.card] : [])),
  index,
  added,
  source,
  later,
  rest,
  info,
  log,
  phase,
  end,
});
let round: RoundState = make([], 0);
const listeners = new Set<() => void>();
const set = (next: RoundState) => {
  round = next;
  listeners.forEach((l) => l());
};

export const getRound = () => round;
// Every change of the round (the keeper on the phone listens: src/review/round-keeper.ts).
export const onRoundChange = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
// Takes the server's items, or plain cards (a round of one deck, the word tapped on the widget).
// `at`: the item to start on (a round kept on the phone opens where the learner was).
// `more`: the rest of a round kept on the phone (round-keeper.ts) and where it stood.
export function setRound(
  list: readonly (ReviewCard | RoundItem)[],
  from: RoundSource = 'today',
  at = 0,
  more: { rest?: RoundItem[]; info?: RoundInfo; log?: Done[]; phase?: Phase; end?: RoundEnd | null } = {},
) {
  source = from;
  later = {};
  rest = more.rest ?? [];
  info = more.info ?? {};
  log = more.log ?? [];
  phase = more.phase ?? 'round';
  end = more.end ?? null;
  set(make(asItems(list), at));
}
const infoOf = (r: Pick<Round, 'canContinue'> & RoundInfo): RoundInfo => ({ canContinue: r.canContinue, newWordsDone: r.newWordsDone, wordsMaking: r.wordsMaking });
// A round from the server (today's, or the next one): its first piece opens now, the others wait in `rest`.
export function startRounds(server: Pick<Round, 'items' | 'canContinue'> & RoundInfo, from: RoundSource = 'today') {
  setRound(asItems(server.items), from, 0, { info: infoOf(server), log });
}
// b20: the server's next answer joins the stream, after the items there. The log of the session stays.
// Hamid, 2026-12-14 ("a card came back twice"): an item already in this round, done or still to come, is not added
// again: a swipe may still be saving, so the server can send its card once more. `repeats` (the server has truly
// nothing new, `takeNext`): an item already done may come again; one still to come is still not added twice.
// Answers how many items joined.
export function appendItems(server: Pick<Round, 'items' | 'canContinue'> & RoundInfo, repeats = false): number {
  const have = new Set((repeats ? round.items.slice(round.index) : round.items).map(itemId));
  const more = asItems(server.items).filter((i) => !have.has(itemId(i)));
  source = 'next';
  info = infoOf(server);
  set(make([...round.items, ...more], round.index, round.added));
  return more.length;
}
// A new session (the goal was reached before): its log starts empty; the items that waited stay first.
export function newSessionLog() {
  log = [];
  set(make(round.items, round.index, round.added));
}
// The app started again in the middle of a session: the log kept on the phone is the session's log again, whatever
// stack opens next (the kept one, a fresh one, or a word tapped on the widget). Without it the end cards counted only
// the words after the new start (Hamid, build 25: "1 word planted").
export function restoreLog(kept: Done[]) {
  log = kept;
}
// What the learner did in this session, for the end cards (src/practice/end-words.ts).
export function record(done: Done) {
  log = [...log, done];
  set(make(round.items, round.index, round.added));
}
// The save answered: the word's garden state after it (for the end cards' clips).
export function recordAfter(key: string, after: Done['after']) {
  const at = log.map((d) => d.key).lastIndexOf(key);
  if (at < 0) return;
  log = log.map((d, i) => (i === at ? { ...d, after } : d));
  set(make(round.items, round.index, round.added));
}
// A swipe or an answer that could not be saved does not count.
export function unrecord(key: string) {
  const at = log.map((d) => d.key).lastIndexOf(key);
  if (at < 0) return;
  log = log.filter((_, i) => i !== at);
  set(make(round.items, round.index, round.added));
}
// Between rounds: the round card, Kai's message, the widget card (see `Phase`).
export function setPhase(next: Phase, withEnd: RoundEnd | null = end) {
  phase = next;
  end = withEnd;
  set(make(round.items, round.index, round.added));
}
export const advance = () => set(make(round.items, round.index + 1));
// After a swipe or a quick-check answer: on to the next item, at once. The save runs in the background (src/review/saver.ts).
export const swiped = () => set(make(round.items, round.index + 1));
// A quick check was skipped: its word takes its place as a normal card, at once.
export function replaceCurrent(item: RoundItem) {
  const items = [...round.items];
  items[round.index] = item;
  set(make(items, round.index));
}
// The server sends this card back once more today (a first Hard): a copy goes to the end of the round.
// `added` is set only when the copy belongs to the last swipe, so Undo takes out the right one.
// The learner met the word, so the copy is planted (Hamid, 2026-12-14: never the empty pot in a session).
export function cameBack(card: ReviewCard) {
  const last = round.items[round.index - 1];
  const copy: ReviewCard = card.planted === false ? { ...card, planted: true } : card;
  set(make([...round.items, { kind: 'card', card: copy }], round.index, last?.kind === 'card' && last.card.id === card.id));
}
// A swipe or an answer could not be saved: its item is the next item again. Nothing else in the round moves.
export function putBack(back: ReviewCard | RoundItem) {
  const item = asItems([back])[0]!;
  const at = round.items.findIndex((it, i) => i < round.index && itemId(it) === itemId(item));
  if (at < 0) return;
  const items = round.items.filter((_, i) => i !== at);
  items.splice(round.index - 1, 0, item);
  // The end cards may be up already (they wait 3 s at most for the last save): they stay, and the item is the first of
  // the next session (Hamid, 2026-12-15: never jump out of what the learner is looking at).
  set(make(items, round.index - 1));
}
// The server took the last step back: that item is current again. A card comes as the server now has it;
// a quick check comes back as it was (the server sends no card for it).
export function undone(card?: ReviewCard | null) {
  if (round.index === 0) return;
  let items = [...round.items];
  const back = items[round.index - 1];
  // The copy the swipe put at the end goes, found by its id: items added after it (the next answer, a practice
  // check, a word made meanwhile) stay.
  if (round.added && back?.kind === 'card') {
    const copy = items.map(itemId).lastIndexOf(back.card.id);
    if (copy >= round.index) items.splice(copy, 1);
  }
  if (card && back?.kind === 'card') items[round.index - 1] = { kind: 'card', card };
  // The swipe that is taken back was a Got it that put a practice check later: it goes too (if not reached yet).
  const checkId = back?.kind === 'card' ? later[back.card.id] : undefined;
  if (back?.kind === 'card' && checkId) {
    items = items.filter((it, i) => i < round.index || itemId(it) !== `check:${checkId}`);
    later = Object.fromEntries(Object.entries(later).filter(([id]) => id !== back.card.id));
  }
  log = log.slice(0, -1); // the round card does not count it any more
  set(make(items, round.index - 1));
}
// Round 3, part G: the server answered a Got it swipe of `cardId` with a practice check of that word. It comes after at
// least 3 other items, counted from the word (the answer may come late), never before the current item, and at the
// end when fewer are left. A check already in the round is not added again.
//
// Build 12 (Hamid, 2026-12-09, item 102; docs/product.md 7.0 "Practice"): practice is mixed with the word cards. From
// that place on, the check takes the first place where no other practice item is next to it, and where the practice
// before and after it is of another type. When no place has both, a place with no practice next to it wins; with no
// word card left to go between, it comes last.
const PRACTICE_GAP = 3;
export function practiceLater(item: RoundItem, cardId: string) {
  if (round.items.some((it) => itemId(it) === itemId(item))) return;
  const word = round.items.findIndex((it) => it.kind === 'card' && it.card.id === cardId);
  const from = Math.min(Math.max(word + 1 + PRACTICE_GAP, round.index), round.items.length);
  const typeOf = (it: RoundItem | undefined) => (it?.kind === 'check' ? it.check.type : null);
  const mine = typeOf(item);
  // How bad a place is: 2 for a practice item right before or after it, 1 for the same type as the practice around it.
  const cost = (at: number) => {
    const beside = typeOf(round.items[at - 1]) || typeOf(round.items[at]) ? 2 : 0;
    const before = round.items.slice(0, at).map(typeOf).filter(Boolean).pop();
    const after = round.items.slice(at).map(typeOf).find(Boolean);
    return beside + (mine && (before === mine || after === mine) ? 1 : 0);
  };
  let at = round.items.length;
  for (let p = round.items.length; p >= from; p--) if (cost(p) <= cost(at)) at = p; // the first of the best places
  const items = [...round.items];
  items.splice(at, 0, item);
  if (item.kind === 'check') later = { ...later, [cardId]: item.check.id };
  set(make(items, round.index, round.added));
}
// Words made while a round is open (a new deck, a word from Kai) join the end of the stream (b20). Items already in the round or waiting, answered or not, are left as they are.
export function addToRound(list: readonly (ReviewCard | RoundItem)[]) {
  const have = new Set([...round.items, ...rest].map(itemId));
  const fresh = asItems(list).filter((i) => !have.has(itemId(i)));
  if (!fresh.length) return;
  set(make([...round.items, ...fresh], round.index, round.added)); // b20: at the end of the stream
}
// The word tapped on the widget while a round is open: it is the current card now. If it was still to come in this
// round, it moves up; a card already swiped today comes as the server sent it (a look card).
export function putFirst(card: ReviewCard) {
  const ahead = round.items.findIndex((it, i) => i >= round.index && it.kind === 'card' && it.card.id === card.id);
  const items = ahead >= 0 ? round.items.filter((_, i) => i !== ahead) : [...round.items];
  items.splice(round.index, 0, ahead >= 0 ? round.items[ahead]! : { kind: 'card', card });
  set(make(items, round.index));
}
// Is the round on screen inside the Review tab? Kept here, not in the screen: opening the app from a widget tap can
// build the tab's screen again while the tapped word is still loading, and the new screen must show the round too.
let openInTab = false;
const openListeners = new Set<() => void>();
export function setOpenInTab(open: boolean) {
  if (openInTab === open) return;
  openInTab = open;
  openListeners.forEach((l) => l());
}
export const getOpenInTab = () => openInTab;
export const onOpenInTabChange = (l: () => void) => (openListeners.add(l), () => void openListeners.delete(l));
const readOpenInTab = () => openInTab;
export function useOpenInTab() {
  return useSyncExternalStore((l) => (openListeners.add(l), () => openListeners.delete(l)), readOpenInTab, readOpenInTab);
}
export const findCard = (id: string) => round.cards.find((c) => c.id === id) ?? null;
export function useRound() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getRound, getRound);
}

// The round opened Make a sentence over the Review tab. When the tab comes back into view it keeps the round where
// it was (it does not load a new one). Read once.
let awayForUseIt = false;
export const leftForUseIt = () => void (awayForUseIt = true);
export function backFromUseIt() {
  const was = awayForUseIt;
  awayForUseIt = false;
  return was;
}
