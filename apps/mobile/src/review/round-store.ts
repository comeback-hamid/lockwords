import { useSyncExternalStore } from 'react';

import type { ReviewCard } from '@/api/client';
import { asItems, itemId, type RoundItem } from '@/review/types';

// Today's round: loaded by the Review tab, walked by the round screen, read by Make a sentence.
// A round is a list of items: word cards and quick checks (V2). `index` counts items.
// `cards` is the same list without the checks, for the parts that only read words.
// `added` = the last swipe put a copy of its card at the end (a first Hard), so an undo knows to take it out.
// `source` (round 3, part B): where the round came from, so a round kept on the phone is read again from the same
// place after a restart: 'today' = `GET /v1/review`, 'next' = "Continue" (`POST /v1/review/next`).
export type RoundSource = 'today' | 'next';
type RoundState = { items: RoundItem[]; cards: ReviewCard[]; index: number; added?: boolean; source: RoundSource };
let source: RoundSource = 'today';
const make = (items: RoundItem[], index: number, added = false): RoundState => ({
  items,
  cards: items.flatMap((i) => (i.kind === 'card' ? [i.card] : [])),
  index,
  added,
  source,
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
export function setRound(list: readonly (ReviewCard | RoundItem)[], from: RoundSource = 'today', at = 0) {
  source = from;
  set(make(asItems(list), at));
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
export function cameBack(card: ReviewCard) {
  const last = round.items[round.index - 1];
  set(make([...round.items, { kind: 'card', card }], round.index, last?.kind === 'card' && last.card.id === card.id));
}
// A swipe or an answer could not be saved: its item is the next item again. Nothing else in the round moves.
export function putBack(back: ReviewCard | RoundItem) {
  const item = asItems([back])[0]!;
  const at = round.items.findIndex((it, i) => i < round.index && itemId(it) === itemId(item));
  if (at < 0) return;
  const items = round.items.filter((_, i) => i !== at);
  items.splice(round.index - 1, 0, item);
  set(make(items, round.index - 1));
}
// The server took the last step back: that item is current again. A card comes as the server now has it;
// a quick check comes back as it was (the server sends no card for it).
export function undone(card?: ReviewCard | null) {
  if (round.index === 0) return;
  const items = round.added ? round.items.slice(0, -1) : [...round.items];
  if (card && items[round.index - 1]?.kind === 'card') items[round.index - 1] = { kind: 'card', card };
  set(make(items, round.index - 1));
}
// Words made while a round is open (a new deck, a word from Kai) join at the end of it. Items already in the round,
// answered or not, are left as they are.
export function addToRound(list: readonly (ReviewCard | RoundItem)[]) {
  const have = new Set(round.items.map(itemId));
  const fresh = asItems(list).filter((i) => !have.has(itemId(i)));
  if (fresh.length) set(make([...round.items, ...fresh], round.index, round.added));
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
