import { z } from '@hono/zod-openapi';
import type { Context } from 'hono';

import type { CardsStore, ReviewCard } from '../app.js';
import { imageUrl, publicOrigin } from '../routes/pictures.js';
import { voiceUrl } from '../voice/routes.js';
import type { ReviewDay } from './day.js';
import type { DayRound, RoundCard } from './store.js';
import { backItems, comeBackRound, comingBack, continueHas, earlyOf, EXTRA_ITEMS, extraRound, fillOf, firstRound, leftOf, MIN_ITEMS, mixed, NEXT_NEW, sparesFirst, waitingOf, withChecks, type Check, type Item, type NextRound, type Practiced } from './round.js';
import { canUseIt, isPlanted } from './srs.js';

// The shapes of a review round (docs/v2/contract.md 5) and how a round is put together for the app.
export const isUuid = (id: string) => z.uuid().safeParse(id).success;

export const ReviewCardSchema = z
  .object({ id: z.string(), deckId: z.string(), deckTopic: z.string(), deckTitleTranslation: z.string().optional(), word: z.string(), translation: z.string(), example: z.string(), exampleTranslation: z.string(), stage: z.number().int(), planted: z.boolean().optional(), canUseIt: z.boolean(), meaning: z.string().optional(), imageUrl: z.string().nullable().optional(), voiceUrl: z.string().nullable().optional(), lookOnly: z.boolean().optional() }) // lookOnly: the card asked for with `first` is not due today: it can be looked at, not swiped. imageUrl: the card's picture (a WebP address); left out when the card has none. planted (item 107): false = an unseen word, not a plant yet; true = a plant at `stage` (0 = seed). Optional: an older server sends none
  .openapi('ReviewCard');
export const QuickCheckSchema = z
  .object({
    id: z.string(),
    cardId: z.string(),
    // spell, sentence (V3 batch 3): only for an app that sends `X-Practice: 3`. They have no options; the answer is the
    // learner's text (`POST /v1/checks/{id}/answer` with `text`).
    type: z.enum(['gap', 'meaning', 'spell', 'sentence']),
    prompt: z.string(), // gap: the sentence with ______; meaning, spell, sentence: the word (spell: heard, never shown)
    word: z.string().optional(), // meaning only. A gap check never shows the word.
    options: z.array(z.string()), // gap: 2, meaning: 3, spell and sentence: none
    answer: z.number().int(), // the place of the right option
    optionsIn: z.enum(['native', 'target']),
  })
  .openapi('QuickCheck');
// A check item also carries its word's card: after a skip the app shows that card.
export const RoundItemSchema = z
  .union([
    // practice (round 5, part D): a word card shown again in a next round. A Hard swipe is a Hard; Got it and Too easy change nothing.
    z.object({ kind: z.literal('card'), card: ReviewCardSchema, practice: z.literal(true).optional() }),
    // practice: a check of a next round ("Continue"). A right answer changes nothing, a wrong one is a Hard, and after a skip the word does not come back as a card.
    z.object({ kind: z.literal('check'), check: QuickCheckSchema, card: ReviewCardSchema, practice: z.literal(true).optional() }),
  ])
  .openapi('RoundItem');
export const RoundSchema = z
  .object({
    items: z.array(RoundItemSchema), // the round: the words due today, then today's new words; some come as a quick check
    canLearnMore: z.boolean(), // a prepared new word is waiting beyond today's number: "Learn 5 more words" (the app builds before round 2)
    canContinue: z.boolean(), // when this round is done, "Continue" (POST /v1/review/next) has something: practice or new words
    newWordsDone: z.boolean(), // round 4: today's new words are used up once this round is done (the daily cap); the next rounds are practice only
    wordsMaking: z.boolean(), // round 4: no new word is ready because the plan's next deck is still being made (and the cap is not reached)
    cards: z.array(ReviewCardSchema), // V1 field: the card of every item. Stays until the app's V2 Review is merged.
  })
  .openapi('Round');

// Only what the app needs: due dates and flags stay on the server. imageUrl and voiceUrl are full addresses,
// sent only for a card that has them (like `meaning`).
export function cardOut(c: Context, card: ReviewCard) {
  const { imageUrl: path, voiceUrl: voice, ...rest } = card;
  return ReviewCardSchema.parse({ ...rest, planted: isPlanted(card), canUseIt: canUseIt(), ...(path ? { imageUrl: imageUrl(publicOrigin(c), path) } : {}), ...(voice ? { voiceUrl: voiceUrl(publicOrigin(c), voice) } : {}) });
}
export const checkOut = (check: Check, card: { word: string }) => ({ id: check.id, cardId: check.cardId, type: check.type, prompt: check.prompt, ...(check.type === 'meaning' ? { word: card.word } : {}), options: check.options, answer: check.answer, optionsIn: check.optionsIn });

// Today's round as the app gets it. `first`: the word tapped on the widget is the first card. Due today = a normal
// card, moved to the front. Not due today (a hard word swiped today comes back tomorrow) = a look card: a swipe on
// it is still refused.
type Items = Item<ReviewCard & { stage: number; hard?: boolean; lastKind?: string | null }>[];
const todaysItems = (d: DayRound): Items => {
  const checked = new Set(d.checked);
  return d.first ? [...withChecks(d.due, d.checks, checked, d.gapFrom), ...firstRound(d.first, d.fresh, d.checks, checked)] : withChecks([...d.due, ...d.fresh], d.checks, checked, d.gapFrom);
};
// Round 3: the practice checks that wait in the open round, in a fixed order: the words of today in the order they
// came (a word swiped Got it), then the words seen before in fill order (Hard first). `skip`: checks that are in the
// round already (a kept next round lists them itself).
function waitingItems(d: DayRound, skip: Set<string> = new Set()): Items {
  const words = new Map(d.waiting.map((card) => [card.id, card]));
  const order = [...d.reviewed, ...d.seen].map((c) => c.id);
  const at = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  return waitingOf(d.practiced)
    .flatMap(([cardId, type]): Items => {
      const card = words.get(cardId);
      const check = d.checks.get(cardId)?.find((k) => k.type === type);
      return card && check && !skip.has(check.id) ? [{ kind: 'check', card, check, practice: true }] : [];
    })
    .sort((a, b) => at(a.card.id) - at(b.card.id) || a.card.id.localeCompare(b.card.id));
}
// The open next round: what is left of the kept one, then the practice checks that wait in it.
function nextLeft(d: DayRound): Items {
  const kept = openNext(d);
  return [...kept, ...waitingItems(d, new Set(kept.flatMap((i) => (i.kind === 'check' ? [i.check.id] : []))))];
}
const itemsOut = (c: Context, items: Items) => items.map((i) => (i.kind === 'check' ? { kind: i.kind, check: checkOut(i.check, i.card), card: cardOut(c, i.card), ...(i.practice ? { practice: true as const } : {}) } : { kind: i.kind, card: cardOut(c, i.card), ...(i.practice ? { practice: true as const } : {}) }));
const uniqueCards = <T extends { card: { id: string } }>(out: T[]) => {
  const seen = new Set<string>();
  return out.map((i) => i.card).filter((card) => !seen.has(card.id) && seen.add(card.id)) as T['card'][];
};

// What is left of the kept next round, as items. A check or card that is gone (a removed word) is left out.
function openNext(d: DayRound): Items {
  if (!d.next) return [];
  const pool = new Map(d.pool.map((card) => [card.id, card]));
  const words = new Map([...d.waiting, ...d.reviewed].map((card) => [card.id, card]));
  return leftOf(d.next, d.practiced, new Set(pool.keys())).flatMap((i): Items => {
    if (i.again) {
      const card = words.get(i.cardId);
      return card ? [{ kind: 'card', card, practice: true }] : [];
    }
    if (!i.checkId) return [{ kind: 'card', card: pool.get(i.cardId)! }];
    const card = words.get(i.cardId);
    const check = d.checks.get(i.cardId)?.find((k) => k.id === i.checkId);
    return card && check ? [{ kind: 'check', card, check, practice: true }] : [];
  });
}
// Will "Continue" have something once `items` are done? The items count as done: a check used up its type for
// today, a card was swiped and can be practiced. A new word that waits beyond them is enough too.
export function canContinue(d: DayRound, items: Items): boolean {
  const practiced: Practiced = { ...d.practiced };
  for (const i of items) if (i.kind === 'check') practiced[i.card.id] = { ...practiced[i.card.id], [i.check.type]: i.practice ? 'right' : 'first' };
  // Round 5 (part D): a word of this round that is swiped comes back in the next one.
  if (items.some((i) => i.kind === 'card' && !i.practice)) return true;
  // Item 107 follow-up: an extra round always has words while a new word is ready or one planted word waits for its day
  // (a word of `items` waits too, once it is done).
  if (items.length > 0 || d.pool.length > 0 || (d.early?.length ?? 0) > 0) return true;
  const inRound = new Set(items.filter((i) => i.kind === 'card').map((i) => i.card.id));
  // Round 4: after the daily cap no new word comes, and a practice round may be all words seen before.
  const capped = capLeftAfter(d, items) <= 0;
  const words = [...d.reviewed, ...items.filter((i) => i.kind === 'card' && !d.reviewed.some((r) => r.id === i.card.id)).map((i) => i.card as RoundCard), ...(capped ? d.seen : [])];
  return continueHas({ waiting: capped ? 0 : d.pool.filter((card) => !inRound.has(card.id)).length, words, checks: d.checks, practiced, from: d.gapFrom });
}
// Round 4 (docs/v2/round-4.md A1): new words that may still start today once `items` are done (its new words count as started).
const capLeftAfter = (d: DayRound, items: Items) => (d.cap ?? Infinity) - (d.newToday ?? 0) - items.filter((i) => i.kind === 'card' && !isPlanted(i.card)).length;
// What the round card says after this round: the cap is reached ("Now we practice"), or the next words are still being made.
export function capFlags(d: DayRound, items: Items): { newWordsDone: boolean; wordsMaking: boolean } {
  const newWordsDone = capLeftAfter(d, items) <= 0;
  const inRound = new Set(items.map((i) => i.card.id));
  return { newWordsDone, wordsMaking: !newWordsDone && d.making === true && d.pool.every((card) => inRound.has(card.id)) };
}
// What Review home says (docs/v2/round-2.md 6): after today's own round, both numbers are 0 and `canContinue` decides.
export function homeOut(d: DayRound) {
  const left = d.next ? nextLeft(d) : [...todaysItems(d), ...waitingItems(d)];
  return { newCount: d.next ? 0 : d.fresh.length, dueCount: d.next ? 0 : d.due.length, canContinue: (d.next ? left.length > 0 : false) || canContinue(d, left) };
}

// "Continue": the next round. The kept one while it is not finished, else a new one: practice of the round before
// (Hard first) mixed with 5 new words (a spare word first). Before today's own round is done: that round, as it is.
// V3 batch 3: an app that shows Spell it and Make a sentence says so on every round it asks for (`X-Practice: 3`).
// From then on the learner's checks follow their level's ladder (round.ts practiceLadder). Kept for good.
export const PRACTICE_HEADER = 'X-Practice';
const notePractice = async (c: Context, store: CardsStore, userId: string) => {
  if (c.req.header(PRACTICE_HEADER) === '3') await store.practiceV3?.(userId);
};

export async function nextOut(c: Context, store: CardsStore, userId: string, now: Date, today: ReviewDay) {
  await notePractice(c, store, userId);
  if (!store.day || !store.startNext) return roundOut(c, store, userId, now, today);
  for (let attempt = 0; attempt < 3; attempt++) {
    const d = await store.day(userId, now, today);
    if (!d.next && d.due.length + d.fresh.length > 0) return roundOut(c, store, userId, now, today);
    let items = mixed(nextLeft(d));
    if (items.length === 0) {
      // Round 4: at most what is left of the daily cap. With the cap reached the round is practice only, Hard first.
      const capLeft = Math.max(0, (d.cap ?? Infinity) - (d.newToday ?? 0));
      const fresh = sparesFirst(d.pool, new Set(d.spareIds), Math.min(NEXT_NEW, capLeft));
      // Round 5 (part D): the words of the round before come back first (Hard first), then the new words, then (round
      // 3) the fill of practice of words seen before up to 10, at most 15 in all.
      const back = backItems(comingBack(d.reviewed, d.next, d.practiced), d.checks, d.practiced, d.gapFrom);
      const base = back.first.length + fresh.length + back.extra.length;
      const taken = new Set([...back.first.map((i) => i.card.id), ...fresh.map((f) => f.id)]);
      // Nothing comes back and no new word: practice of today's words goes on while one has a check type left.
      const goOn = base > 0 || capLeft === 0 || fillOf(d.reviewed, d.checks, d.practiced, taken, 1, d.gapFrom).length > 0;
      const fill = goOn ? fillOf(uniqueById([...d.reviewed, ...d.seen]), d.checks, d.practiced, taken, MIN_ITEMS - base, d.gapFrom) : [];
      // Build 12 (102): practice is mixed with the word cards, and the types take turns (round.ts `mixed`).
      items = mixed(comeBackRound(back.first, fresh, back.extra, fill));
      // Item 107 follow-up (docs/product.md 7.5 "Extra rounds"): never an empty round. New words of the next decks (past
      // the day's cap: the learner asked for more) and early reviews of words whose day has not come, in turns.
      let clear: string[] = [];
      if (items.length === 0) {
        const more = sparesFirst(d.pool, new Set(d.spareIds), EXTRA_ITEMS);
        const early = earlyOf(d.early ?? [], new Set(d.reviewed.map((card) => card.id)), d.practiced, more.length > 0);
        items = extraRound(early.words, more);
        if (early.again) clear = items.filter((i) => i.practice).map((i) => i.card.id);
      }
      if (items.length > 0) {
        const next: NextRound = { n: (d.next?.n ?? 1) + 1, items: items.map((i) => (i.kind === 'check' ? { cardId: i.card.id, checkId: i.check.id, type: i.check.type } : i.practice ? { cardId: i.card.id, again: true as const } : { cardId: i.card.id })) };
        // Another call made this round at the same moment: read it.
        if (!(await store.startNext(userId, today.day, next.n - 1, next, Math.max(0, items.filter((i) => i.kind === 'card' && !i.practice).length - d.room), clear))) continue;
      }
    }
    const out = itemsOut(c, items);
    return { items: out, canLearnMore: false, canContinue: items.length > 0 && canContinue(d, items), ...capFlags(d, items), cards: uniqueCards(out) };
  }
  return { items: [], canLearnMore: false, canContinue: false, newWordsDone: false, wordsMaking: false, cards: [] };
}

const uniqueById = <T extends { id: string }>(list: T[]) => {
  const seen = new Set<string>();
  return list.filter((x) => !seen.has(x.id) && seen.add(x.id));
};

// Round 3 (part C): today's own round, when it starts with fewer than 10 items, is filled up with practice of words
// seen before (Hard first), once. The checks then wait in the round (`later`) until they are done.
async function fillToday(store: CardsStore, userId: string, today: ReviewDay, d: DayRound): Promise<boolean> {
  if (!store.fill || d.next || d.filled) return false;
  const own = todaysItems(d);
  if (own.length === 0) return false; // nothing starts: no round to fill
  const waiting = waitingItems(d);
  const skip = new Set([...own, ...waiting].map((i) => i.card.id));
  const fill = fillOf(d.seen, d.checks, d.practiced, skip, MIN_ITEMS - own.length - waiting.length, d.gapFrom);
  return store.fill(userId, today.day, fill.map((f) => ({ cardId: f.card.id, type: f.check.type })));
}

export async function roundOut(c: Context, store: CardsStore, userId: string, now: Date, today: ReviewDay, opts: { deckId?: string; first?: string } = {}) {
  await notePractice(c, store, userId);
  let items: Items;
  let canLearnMore = false;
  let more = false;
  let flags = { newWordsDone: false, wordsMaking: false };
  if (store.day) {
    let d = await store.day(userId, now, today, opts.deckId);
    if (!opts.deckId && (await fillToday(store, userId, today, d))) d = await store.day(userId, now, today);
    // Round 3: the practice checks that wait in today's own round come at its end. After it (a next round is open),
    // this round stays empty: they are in the next round's answer.
    // Build 12 (102): they are mixed in between the word cards, never two practice items in a row (round.ts `mixed`).
    items = opts.deckId || d.next ? todaysItems(d) : mixed([...todaysItems(d), ...waitingItems(d)]);
    canLearnMore = d.more;
    more = homeOut(d).canContinue;
    if (!opts.deckId) flags = capFlags(d, d.next ? nextLeft(d) : items);
  } else {
    // A store with no history (some tests): every card it gives, as cards.
    items = (await store.round(userId, now, today, opts.deckId)).map((card) => ({ kind: 'card' as const, card }));
  }
  let out = itemsOut(c, items);
  const { first } = opts;
  if (first !== undefined && isUuid(first)) {
    const mine = out.find((i) => i.card.id === first);
    if (mine) out = [{ kind: 'card', card: mine.card }, ...out.filter((i) => i.card.id !== first)];
    else {
      const card = await store.get(userId, first);
      if (card && !card.known) out = [{ kind: 'card', card: { ...cardOut(c, card), lookOnly: true } }, ...out];
    }
  }
  // `cards` is the V1 field: the V1 app swipes every card in it, so a practice check's word is left out.
  return { items: out, canLearnMore, canContinue: more, ...flags, cards: uniqueCards(out.filter((i) => !('practice' in i && i.practice))) };
}
