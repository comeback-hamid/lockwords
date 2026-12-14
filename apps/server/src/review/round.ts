import type { LevelCode } from '../plan/template.js';
import { isPlanted } from './srs.js';

// What a review round holds (docs/product.md 7.2 "V2 changes", docs/v2/contract.md 5). Pure: everything is passed in.
// A round is the words due today, then today's new words. Some items are a quick check in place of a card.
export const WORDS_PER_DAY = 10; // a learner with no profile
export const MORE_WORDS = 5; // "Learn 5 more words"
// Round 4 (docs/v2/round-4.md A1): new words a day, today's own round included. After it the rounds are practice only.
export const DAILY_NEW = 20;
export const dailyCap = (wordsPerDay: number) => Math.max(DAILY_NEW, 2 * wordsPerDay);

// Today's new words: taken in deck order (single-word decks, then the plan) until today's room is used.
// When a deck has no new word left the next deck goes on by itself. A plan deck that is not prepared yet stops the
// list: its words come first, so the decks after it wait for it (about a minute). A deck of the learner's own that
// is still being made is passed over. `more`: a prepared new word was left out by the room ("Learn 5 more words").
export function pickNew<T>(decks: { ready: boolean; plan: boolean; cards: T[] }[], room: number): { cards: T[]; more: boolean } {
  const cards: T[] = [];
  let more = false;
  for (const deck of decks) {
    if (deck.cards.length === 0) continue;
    if (!deck.ready) {
      if (deck.plan) break;
      continue;
    }
    for (const card of deck.cards) {
      if (cards.length < room) cards.push(card);
      else more = true;
    }
    if (more) break;
  }
  return { cards, more };
}

// V3 batch 3: 'spell' (hear it, spell it) and 'sentence' (make a sentence) have no options; the learner's text is judged.
export type CheckType = 'gap' | 'meaning' | 'spell' | 'sentence';
export type Check = { id: string; cardId: string; type: CheckType; prompt: string; options: string[]; answer: number; optionsIn: 'native' | 'target'; translation?: string; translationAnswer?: string }; // translation (gap, A0–A1): the sentence in the learner's own language with the gap, and the words that fill it
// practice: a check of a next round ("Continue"); on a card (round 5, part D), a word card shown again: it never moves the word up.
export type Item<C> = { kind: 'card'; card: C; practice?: true } | { kind: 'check'; card: C; check: Check; practice?: true };
type RoundCard = { id: string; stage: number; plantedAt?: Date | null; lastKind?: string | null };

// Decided (B2, 2026-12-02): pick the meaning while the word is young, fill the gap after. The numbers in the next
// three notes are the ones from before item 107's follow-up; today's are one stage lower (see GAP_FROM below).
// V3 batch 0 (Hamid, 2026-12-08): the practice type fits the level. `gapFrom` = the stage where fill the gap starts:
// A0 and A1 from 4 (pick the meaning is simpler), A2 from 3 (the rule before), B1 and up from 2. With no level: 3.
// Item 107 follow-up (Hamid, 2026-12-09: "practice must show early"): growth is slow now (a new word is a seed, a
// sprout on day 2, a young plant on day 5), so every type starts ONE STAGE EARLIER than above, and pick the meaning
// is the type of a seed (stage 0). `gapFrom`: A0 and A1 from 3, A2 from 2, B1 and up from 1. With no level: 2.
export const GAP_FROM = 2;
export const gapFrom = (level: LevelCode): number => (level === 'a0' || level === 'a1' ? 3 : level === 'a2' ? 2 : 1);
// V3 batch 3 (Hamid, 2026-12-08; docs/product.md 7.2 "V3 batch 3"): a ladder = the types of a level, each from a stage.
// Spell it for A0–A2, Make a sentence for B1 and up. Only for an app that shows them (users.practice_v3); an older
// app gets the batch 0 number (`gapFrom`): pick the meaning, then fill the gap.
export type Ladder = readonly { type: CheckType; from: number }[];
// Where a function takes `from`: a number (batch 0) or a ladder (V3).
export type From = number | Ladder;
export const ladderOf = (from: From): Ladder => (typeof from === 'number' ? [{ type: 'meaning', from: 0 }, { type: 'gap', from }] : from);
// Item 107 follow-up: one stage earlier than before (it was meaning 1, spell 3 / 2, gap 4 / 3 / 2, sentence 4).
export function practiceLadder(level: LevelCode): Ladder {
  if (level === 'a0' || level === 'a1') return [{ type: 'meaning', from: 0 }, { type: 'spell', from: 2 }, { type: 'gap', from: 3 }];
  if (level === 'a2') return [{ type: 'meaning', from: 0 }, { type: 'spell', from: 1 }, { type: 'gap', from: 2 }];
  return [{ type: 'meaning', from: 0 }, { type: 'gap', from: 1 }, { type: 'sentence', from: 3 }];
}
// The type of a stage: the last type of the ladder that has started.
export const typeFor = (stage: number, from: From = GAP_FROM): CheckType => {
  const ladder = ladderOf(from);
  return [...ladder].reverse().find((t) => stage >= t.from)?.type ?? ladder[0]!.type;
};
export const checkType = (stage: number): Check['type'] => typeFor(stage);
// Walkthrough 2026-12-08: a B2 learner got no Make a sentence in 4 rounds. A practice answer never moves a word, and
// the stage of Make a sentence is about 10 days away. So from the stage of fill the gap (a sprout since item 107; never
// a seed), B1 and up get Make a sentence first for one word in three (by the word: the same all day and every day), and
// a word that had another type today gets Make a sentence next, before pick the meaning (docs/product.md 7.2 "V3 batch 3").
export function sentenceFirst(cardId: string): boolean {
  let h = 0;
  for (const ch of cardId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 3 === 0;
}
const hasSentence = (from: From) => ladderOf(from).some((t) => t.type === 'sentence');
export function typeOfCard(card: { id: string; stage: number }, from: From = GAP_FROM): CheckType {
  const type = typeFor(card.stage, from);
  return type === 'gap' && hasSentence(from) && sentenceFirst(card.id) ? 'sentence' : type;
}
const pick = (checks: Check[] | undefined, type: Check['type']) => checks?.find((c) => c.type === type) ?? checks?.[0];
// The check of a card in a normal round: the type of its stage; when the card has none (Spell it for a long item, see
// `spellable`), the latest other type its stage allows, never a type whose stage has not come.
const pickNow = (checks: Check[] | undefined, card: { id: string; stage: number }, from: From) =>
  checks?.find((c) => c.type === typeOfCard(card, from)) ?? [...typesNow(card, from)].reverse().map((t) => checks?.find((c) => c.type === t)).find(Boolean) ?? checks?.[0];
// Content test 2026-12-10 (decided for Hamid by the lead session): Spell it only for an item of 1 or 2 words. An A2
// learner was asked to spell "Nice to see you again". A longer item gets the other types of its level.
export const spellable = (word: string) => word.trim().split(/\s+/u).filter(Boolean).length <= 2;
// Spell it is right with the same letters: case and spaces do not count, accents and other marks do.
export const spelledRight = (word: string, text: string) => {
  const bare = (s: string) => s.normalize('NFC').toLocaleLowerCase().replace(/\s+/gu, '');
  return bare(text).length > 0 && bare(text) === bare(word);
};

const EVERY = 3; // at most 1 check in every 3 items (round 2, 2026-12-03; it was 5)
// Only a word whose last review was a Got it swipe can come as a check: after a check answer, a Hard or a sentence
// the learner sees the card again first.
const GOT_IT = ['got_it', 'easy'];

// A normal round. A check takes the place of its card, and needs 2 other items before it since the start of the
// round or the last check. `checkedToday`: words whose check was answered or skipped today; they come as cards.
export function withChecks<C extends RoundCard>(cards: C[], checks: Map<string, Check[]>, checkedToday: Set<string>, from: From = GAP_FROM): Item<C>[] {
  let since = 0;
  return cards.map((card) => {
    const check = since >= EVERY - 1 && isPlanted(card) && GOT_IT.includes(card.lastKind ?? '') && !checkedToday.has(card.id) ? pickNow(checks.get(card.id), card, from) : undefined;
    since = check ? 0 : since + 1;
    return check ? { kind: 'check' as const, card, check } : { kind: 'card' as const, card };
  });
}

// The learner's very first round: exactly 2 checks, a meaning then a gap, each right after cards the learner has
// just seen: after the 3rd card about the 2nd word, and after the 7th (or the last) card about the word before it.
// These checks are extra items; their cards are in the round too. `seen`: today's new words that were already
// swiped, in order (the round is read again in the middle); `left`: the ones still to come. Only what is left is sent.
const FIRST_CHECKS: { after: number; type: Check['type'] }[] = [{ after: 2, type: 'meaning' }, { after: 6, type: 'gap' }];
export function firstRound<C extends { id: string; known?: boolean }>(seen: C[], left: C[], checks: Map<string, Check[]>, checkedToday: Set<string>): Item<C>[] {
  const all = [...seen, ...left];
  const after = new Map<number, Item<C>>();
  const asked = new Set<string>();
  for (const spot of FIRST_CHECKS) {
    const at = Math.min(spot.after, all.length - 1);
    if (at < 1 || after.has(at)) continue;
    // The word before the card just seen; if it has no check (or was swiped Too easy), the nearest word seen so far that has one.
    const word = [at - 1, at, ...Array.from({ length: at - 1 }, (_, i) => at - 2 - i)].map((i) => all[i]!).find((c) => !c.known && !asked.has(c.id) && pick(checks.get(c.id), spot.type));
    if (!word) continue;
    asked.add(word.id);
    after.set(at, { kind: 'check', card: word, check: pick(checks.get(word.id), spot.type)! });
  }
  // Exactly 2 in the whole first round: a check answered or skipped today is one of them, also when the list grew since.
  let room = FIRST_CHECKS.length - checkedToday.size;
  const items: Item<C>[] = [];
  for (const [at, card] of all.entries()) {
    if (at >= seen.length) items.push({ kind: 'card', card });
    const check = after.get(at);
    if (check && !checkedToday.has(check.card.id) && room-- > 0) items.push(check);
  }
  return items;
}

// ---- "Continue": a next round, and practice on the same day (docs/v2/round-2.md 6) ----
export const NEXT_NEW = 5; // new words in a next round
const PRACTICE_RUN = 2; // about 2 practice checks, then a new word
const TYPES: CheckType[] = ['meaning', 'gap', 'spell', 'sentence']; // every type, for the marks of a day
// The checks a word had today, by type. `first`: in the normal round (answered or skipped). `right`, `wrong`, `skip`:
// as practice. `later` (round 3): a practice check waits in the round that is open now: one for each word swiped
// Got it (part G), and the practice that fills a short round (part C). Not done yet.
// Round 5 (part D): `card` = the word card shown again in a next round: `right` (Got it or Too easy, nothing changed)
// or `wrong` (Hard).
export type Practiced = Record<string, Partial<Record<Check['type'] | 'card', 'first' | 'right' | 'wrong' | 'skip' | 'later'>>>;
// A next round as it is kept for the day: its items in order. `checkId` = a practice check; `again` = a word card shown
// again (round 5); with neither a new word.
export type NextItem = { cardId: string; checkId?: string; type?: Check['type']; again?: true };
export type NextRound = { n: number; items: NextItem[] }; // n: 2 for the first "Continue" of the day, then 3, …

const HARD_KINDS = ['hard', 'check_wrong'];
const DONE = ['right', 'wrong', 'skip']; // a practice check that was done
// The check a word can be practiced with now: a check that waits for it (`later`) first, else a type it did not have
// today, the type of its stage first. None when it had both, when it has no check, or when its practice was skipped
// today (it then left the rounds).
export function practiceCheck(card: RoundCard, checks: Check[] | undefined, had: Practiced[string] = {}, from: From = GAP_FROM, avoid?: CheckType): Check | undefined {
  if (!checks || Object.values(had).includes('skip')) return undefined;
  const waiting = TYPES.find((t) => had[t] === 'later');
  if (waiting) return checks.find((c) => c.type === waiting);
  const first = typeOfCard(card, from);
  const ladder = ladderOf(from).map((t) => t.type);
  // B1 and up: Make a sentence next, then the type of the stage, then the rest.
  const types = hasSentence(from) ? [...new Set<CheckType>(['sentence', typeFor(card.stage, from), ...ladder])] : ladder;
  const can = [first, ...types.filter((t) => t !== first)].filter((t) => !had[t]).flatMap((t) => checks.find((c) => c.type === t) ?? []);
  // Build 12 (102): never the same type twice in a row. `avoid` = the type of the practice before this one: the word
  // takes another type that its level and stage allow now, when it has one.
  if (!can[0] || can[0].type !== avoid) return can[0];
  const now = typesNow(card, from);
  return can.find((c) => c.type !== avoid && now.includes(c.type)) ?? can[0];
}
// The types a word can have now: the types of its level whose stage has come (and Make a sentence from stage 1, B1 and
// up: one stage earlier since item 107, like the ladder). A seed has pick the meaning only.
export const typesNow = (card: { stage: number }, from: From = GAP_FROM): CheckType[] => [
  ...new Set<CheckType>([...ladderOf(from).filter((t) => card.stage >= t.from).map((t) => t.type), ...(hasSentence(from) && card.stage >= 1 ? (['sentence'] as const) : [])]),
];
// One check per word, in this order, the types taking turns (build 12, 102).
function inTurn<C extends RoundCard>(words: C[], checks: Map<string, Check[]>, practiced: Practiced, from: From): { card: C; check: Check }[] {
  let last: CheckType | undefined;
  return words.flatMap((card) => {
    const check = practiceCheck(card, checks.get(card.id), practiced[card.id], from, last);
    if (!check) return [];
    last = check.type;
    return [{ card, check }];
  });
}
// The type that waits most in the open round (`later`), if one does: the next practice check stays away from it, so
// the checks that wait take turns between the types (build 12, 102).
export function crowded(practiced: Practiced): CheckType | undefined {
  const count = (t: CheckType) => Object.values(practiced).filter((had) => had[t] === 'later').length;
  const [top, second] = TYPES.map((t) => ({ t, n: count(t) })).sort((a, b) => b.n - a.n);
  return top && top.n > (second?.n ?? 0) ? top.t : undefined;
}

// Practice of the round before: one check per word. Words whose last swipe or answer was Hard (or wrong) come first.
export function practiceOf<C extends RoundCard>(words: C[], checks: Map<string, Check[]>, practiced: Practiced, from: From = GAP_FROM): { card: C; check: Check }[] {
  const hard = (card: C) => HARD_KINDS.includes(card.lastKind ?? '');
  return inTurn([...words.filter(hard), ...words.filter((c) => !hard(c))], checks, practiced, from);
}

// ---- Round 3 (docs/v2/round-3.md C and G) ----
// The one number of "every round has at least 10 cards" (Hamid, 2026-12-09, item 128; docs/product.md 7.2): a round
// that starts has at least this many items while the learner has enough words. It is filled up in this order: practice
// of words seen before (round 3), then early reviews and new words past the day's number (`extraRound` below).
export const MIN_ITEMS = 10;
export const LATER_AFTER = 3; // a word swiped Got it gets its practice check after at least this many other items
// Practice that fills a short round: words the learner has seen, Hard words first (a word that is hard now, or whose
// last swipe or answer was Hard or wrong), each with the check it can be practiced with now. `skip`: words already in
// the round. At most `count`.
export function fillOf<C extends RoundCard & { hard?: boolean }>(words: C[], checks: Map<string, Check[]>, practiced: Practiced, skip: Set<string>, count: number, from: From = GAP_FROM): { card: C; check: Check }[] {
  if (count <= 0) return [];
  const seen = new Set(skip);
  const own = words.filter((card) => !seen.has(card.id) && seen.add(card.id));
  const hard = (card: C) => card.hard === true || HARD_KINDS.includes(card.lastKind ?? '');
  return inTurn([...own.filter(hard), ...own.filter((c) => !hard(c))], checks, practiced, from).slice(0, count);
}
// Round 4: Hard words first (a word that is hard now, or whose last swipe or answer was Hard or wrong). Keeps the order otherwise.
export function hardFirst<C extends RoundCard & { hard?: boolean }>(list: { card: C; check: Check }[]): { card: C; check: Check }[] {
  const hard = (p: { card: C }) => p.card.hard === true || HARD_KINDS.includes(p.card.lastKind ?? '');
  return [...list.filter(hard), ...list.filter((p) => !hard(p))];
}
// The practice checks that wait in the open round (`later`), as [cardId, type].
export const waitingOf = (practiced: Practiced): [string, Check['type']][] =>
  Object.entries(practiced).flatMap(([cardId, had]) => TYPES.filter((t) => had[t] === 'later').map((t) => [cardId, t] as [string, Check['type']]));

// The items of a next round, mixed: 2 practice checks, a new word, and so on. What is left of either comes last.
export function nextItems<C extends RoundCard, N>(practice: { card: C; check: Check }[], fresh: N[]): Item<C | N>[] {
  const items: Item<C | N>[] = [];
  let p = 0, n = 0;
  while (p < practice.length || n < fresh.length) {
    for (let run = 0; run < PRACTICE_RUN && p < practice.length; run++, p++) items.push({ kind: 'check', card: practice[p]!.card, check: practice[p]!.check, practice: true });
    if (n < fresh.length) items.push({ kind: 'card', card: fresh[n++]! });
  }
  return items;
}

// The new words of a next round: plan order. A spare word that took the place of a Too easy word is saved at the end
// of its deck (`takeSpare`), so it comes after the deck's other new words (Hamid, 2026-12-14; it came first before).
export function newInOrder<T>(pool: T[], count: number): T[] {
  return pool.slice(0, count);
}

// What is still to do of a kept next round: a practice check that has no answer (or skip) yet, and a new word that
// is still new. `stillNew`: the round's words that were not swiped yet.
export function leftOf(next: NextRound, practiced: Practiced, stillNew: Set<string>): NextItem[] {
  return next.items.filter((i) => (i.again ? !DONE.includes(practiced[i.cardId]?.card ?? '') : i.checkId && i.type ? !DONE.includes(practiced[i.cardId]?.[i.type] ?? '') : stillNew.has(i.cardId)));
}

// Will "Continue" have something: a new word waits, or a word of today can still be practiced.
export function continueHas(d: { waiting: number; words: RoundCard[]; checks: Map<string, Check[]>; practiced: Practiced; from?: From }): boolean {
  return d.waiting > 0 || practiceOf(d.words, d.checks, d.practiced, d.from).length > 0;
}

// ---- Round 5 (docs/v2/round-5.md D): swiped words come back in the next round ----
export const MAX_ITEMS = 15; // a round holds at most this many items (round 4: 10 to 15)
const isHard = (c: RoundCard & { hard?: boolean }) => HARD_KINDS.includes(c.lastKind ?? '');

// The words of the round before that come back, in the order they came. Today's first next round: every word of
// today's own round that was swiped Got it or Hard, or answered (`reviewed`). A later one: the new words of the round
// before that were swiped (they are in `reviewed` now), and its practice items that ended Hard (a card swiped Hard, a
// check answered wrong). Too easy words are not in `reviewed` (they left their deck).
export function comingBack<C extends RoundCard>(reviewed: C[], before: NextRound | null, practiced: Practiced): C[] {
  if (!before) return reviewed;
  const ids = new Set(
    before.items
      .filter((i) => (i.again ? practiced[i.cardId]?.card === 'wrong' : i.checkId && i.type ? practiced[i.cardId]?.[i.type] === 'wrong' : true))
      .map((i) => i.cardId),
  );
  return reviewed.filter((c) => ids.has(c.id));
}

// How each word comes back. Hard: its word card again, and a practice check (`extra`) when it has a type left today.
// Got it: a practice check, or its word card when no check type is left. Hard words first, each in the order it came.
export function backItems<C extends RoundCard>(words: C[], checks: Map<string, Check[]>, practiced: Practiced, from: From = GAP_FROM): { first: Item<C>[]; extra: { card: C; check: Check }[] } {
  const first: Item<C>[] = [];
  const extra: { card: C; check: Check }[] = [];
  let last: CheckType | undefined; // build 12 (102): the types take turns
  for (const card of [...words.filter(isHard), ...words.filter((c) => !isHard(c))]) {
    const check = practiceCheck(card, checks.get(card.id), practiced[card.id], from, last);
    if (check) last = check.type;
    if (isHard(card)) {
      first.push({ kind: 'card', card, practice: true });
      if (check) extra.push({ card, check });
    } else first.push(check ? { kind: 'check', card, check, practice: true } : { kind: 'card', card, practice: true });
  }
  return { first, extra };
}

// The next round, in order: the words that come back, the new words, then the fill; each Hard word's check goes at
// least LATER_AFTER items after its card (at the end when the round is shorter), never before the new words.
// At most MAX_ITEMS: what does not fit is left out in this order: the fill, the Hard words' checks, the new words.
// The first item of each word that comes back is always in.
export function comeBackRound<C extends RoundCard, N>(first: Item<C>[], fresh: N[], extra: { card: C; check: Check }[], fill: { card: C; check: Check }[]): Item<C | N>[] {
  let room = Math.max(MAX_ITEMS, first.length) - first.length;
  const take = <T>(list: T[]) => {
    const kept = list.slice(0, Math.max(0, room));
    room -= kept.length;
    return kept;
  };
  const freshIn = take(fresh), extraIn = take(extra), fillIn = take(fill);
  const items: Item<C | N>[] = [...first, ...freshIn.map((card) => ({ kind: 'card' as const, card })), ...fillIn.map((f) => ({ kind: 'check' as const, card: f.card, check: f.check, practice: true as const }))];
  const notBefore = first.length + freshIn.length;
  for (const e of extraIn) {
    const at = items.findIndex((i) => i.kind === 'card' && i.card === e.card);
    const spot = Math.min(items.length, Math.max(notBefore, at + LATER_AFTER + 1));
    items.splice(spot, 0, { kind: 'check', card: e.card, check: e.check, practice: true });
  }
  return items;
}

// ---- Item 107 follow-up (Hamid, 2026-12-09; docs/product.md 7.5 "Extra rounds") ----
// "If users wish to swipe more rounds, we must always show some words." When a next round would be empty (nothing
// comes back, the day's new words are used up, no practice type is left), it is an extra round: new words of the next
// decks and EARLY REVIEWS take turns, about half and half. An early review is the word card of a planted word whose
// day has not come, shown again (`practice: true`, like a word that comes back in round 5): Got it and Too easy change
// nothing (the word was not due), Hard is a Hard.
export const EXTRA_ITEMS = MIN_ITEMS;
// The words for the early reviews. `waits`: the planted words that are not due today, the nearest day first.
// A word met today (swiped or answered: `metToday`) or shown again today (`card` in `practiced`) is left out. When that
// leaves none and no new word is ready either, every word that waits comes again (`again`: their marks of today are
// cleared when the round is kept), so the round is never empty while the learner has one planted word.
export function earlyOf<C extends { id: string }>(waits: C[], metToday: Set<string>, practiced: Practiced, hasNew: boolean): { words: C[]; again: boolean } {
  const words = waits.filter((c) => !metToday.has(c.id) && !practiced[c.id]?.card);
  if (words.length > 0 || hasNew) return { words, again: false };
  return { words: waits, again: waits.length > 0 };
}
// The round: an early review, a new word, and so on. Half of each; when one side is short the other fills the round.
export function extraRound<C extends { id: string }, N extends { id: string }>(early: C[], fresh: N[], size = EXTRA_ITEMS): Item<C | N>[] {
  const half = Math.ceil(size / 2);
  const e = Math.min(early.length, Math.max(half, size - fresh.length));
  const n = Math.min(fresh.length, size - e);
  const items: Item<C | N>[] = [];
  for (let k = 0; k < Math.max(e, n); k++) {
    if (k < e) items.push({ kind: 'card', card: early[k]!, practice: true });
    if (k < n) items.push({ kind: 'card', card: fresh[k]! });
  }
  return items;
}

// ---- Item 128 (Hamid, 2026-12-09: "every round has at least 10 cards"; docs/product.md 7.2) ----
// A next round that is still short after its practice is filled up to 10 the way an extra round is made (`extraRound`
// above, with the size that is missing): early reviews and new words in turns, about half each, also past the day's
// cap. So a round is never 2 or 3 practice items alone.
// Is today's own round over, with only a few new words that came late (a spare word of a Too easy word, a word from
// Kai, a deck made meanwhile)? Then "Continue" does not give them as a round of 2 or 3: they are the first new words
// of a full next round. Never for a day that was not started (its own round keeps the day's number of new words), and
// never while a word is due (a due word is reviewed in today's own round).
export function lateWords(d: { started: boolean; due: number; fresh: number; left: number }): boolean {
  return d.started && d.due === 0 && d.fresh > 0 && d.left < MIN_ITEMS;
}

// ---- Build 12, item 102 (Hamid, 2026-12-09; docs/product.md 7.0 "Practice") ----
// Every round goes through here before it is sent (and before a next round is kept). Two rules:
// 1. Never two practice items next to each other while a word card can go between them. When a round breaks this (the
//    practice that waits at its end, the words that come back at its start), its checks are spread between the word
//    cards, evenly: inside the round first, then at its end, and before the first word only when nothing else is left.
// 2. Never the same practice type twice in a row while a check of another type is in the round: the checks change
//    places with each other, the places stay.
// A check whose own word card is in the round (the first round's two checks, a Hard word's check) keeps its place
// after that card. The word cards keep their order. A round that follows both rules comes back as it is.
type Mixable = Item<{ id: string }>;
type CheckOf<I> = I & { kind: 'check' };
const isCheck = <I extends Mixable>(i: I | undefined): i is CheckOf<I> => i?.kind === 'check';
const cardIds = (items: Mixable[]) => new Set(items.flatMap((i) => (i.kind === 'card' ? [i.card.id] : [])));
export function mixed<I extends Mixable>(items: I[]): I[] {
  const together = items.some((i, at) => at > 0 && isCheck(i) && isCheck(items[at - 1]));
  return inTurns(together ? apart(items) : items);
}
function apart<I extends Mixable>(items: I[]): I[] {
  const base = items.filter((i) => !isCheck(i)); // the word cards
  const checks = items.filter(isCheck);
  // A gap is a place between two word cards (0 = before the first, base.length = after the last).
  let gaps = base.map((_, g) => g).filter((g) => g > 0);
  if (checks.length > gaps.length && base.length > 0) gaps = [...gaps, base.length];
  if (checks.length > gaps.length) gaps = [0, ...gaps];
  const n = Math.min(checks.length, gaps.length);
  const taken = new Set(checks.slice(0, n).map((_, j) => gaps[Math.floor(((j + 0.5) * gaps.length) / n)]!));
  const out: I[] = [];
  // A check of a word whose card is in the round needs LATER_AFTER other items after that card (a Hard word's check).
  const may = (check: I) => {
    const own = out.findIndex((i) => i.kind === 'card' && i.card.id === check.card.id);
    return own < 0 ? !base.some((i) => i.card.id === check.card.id) : out.length - own > LATER_AFTER;
  };
  for (let g = 0; g <= base.length; g++) {
    const at = taken.has(g) ? checks.findIndex(may) : -1;
    if (at >= 0) out.push(...checks.splice(at, 1));
    if (g < base.length) out.push(base[g]!);
  }
  return [...out, ...checks]; // more practice than places: the rest comes last
}
function inTurns<I extends Mixable>(items: I[]): I[] {
  const places = items.flatMap((i, at) => (isCheck(i) ? [at] : []));
  const typeAt = (at: number) => (items[at] as CheckOf<I>).check.type;
  if (!places.some((at, k) => k > 0 && typeAt(at) === typeAt(places[k - 1]!))) return items;
  const tied = cardIds(items);
  const pool = places.map((at) => items[at] as CheckOf<I>).filter((i) => !tied.has(i.card.id));
  const out = [...items];
  let last: CheckType | undefined;
  for (const at of places) {
    const here = items[at] as CheckOf<I>;
    if (tied.has(here.card.id)) {
      last = here.check.type;
      continue;
    }
    // Another type than the one before: the type with the most checks left first (so none is left over in a row).
    const left = (t: CheckType) => pool.filter((i) => i.check.type === t).length;
    const pick = pool.filter((i) => i.check.type !== last).reduce<CheckOf<I> | undefined>((best, i) => (!best || left(i.check.type) > left(best.check.type) ? i : best), undefined) ?? pool[0]!;
    pool.splice(pool.indexOf(pick), 1);
    out[at] = pick;
    last = pick.check.type;
  }
  return out;
}
