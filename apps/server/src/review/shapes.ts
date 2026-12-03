import { z } from '@hono/zod-openapi';
import type { Context } from 'hono';

import type { CardsStore, ReviewCard } from '../app.js';
import { imageUrl, publicOrigin } from '../routes/pictures.js';
import { voiceUrl } from '../voice/routes.js';
import type { ReviewDay } from './day.js';
import type { DayRound, RoundCard } from './store.js';
import { continueHas, firstRound, leftOf, NEXT_NEW, nextItems, practiceOf, sparesFirst, withChecks, type Check, type Item, type NextRound, type Practiced } from './round.js';
import { canUseIt } from './srs.js';

// The shapes of a review round (docs/v2/contract.md 5) and how a round is put together for the app.
export const isUuid = (id: string) => z.uuid().safeParse(id).success;

export const ReviewCardSchema = z
  .object({ id: z.string(), deckId: z.string(), deckTopic: z.string(), deckTitleTranslation: z.string().optional(), word: z.string(), translation: z.string(), example: z.string(), exampleTranslation: z.string(), stage: z.number().int(), canUseIt: z.boolean(), meaning: z.string().optional(), imageUrl: z.string().nullable().optional(), voiceUrl: z.string().nullable().optional(), lookOnly: z.boolean().optional() }) // lookOnly: the card asked for with `first` is not due today: it can be looked at, not swiped. imageUrl: the card's picture (a WebP address); left out when the card has none
  .openapi('ReviewCard');
export const QuickCheckSchema = z
  .object({
    id: z.string(),
    cardId: z.string(),
    type: z.enum(['gap', 'meaning']),
    prompt: z.string(), // gap: the sentence with ______; meaning: the word
    word: z.string().optional(), // meaning only. A gap check never shows the word.
    options: z.array(z.string()), // gap: 2, meaning: 3
    answer: z.number().int(), // the place of the right option
    optionsIn: z.enum(['native', 'target']),
  })
  .openapi('QuickCheck');
// A check item also carries its word's card: after a skip the app shows that card.
const RoundItemSchema = z
  .union([
    z.object({ kind: z.literal('card'), card: ReviewCardSchema }),
    // practice: a check of a next round ("Continue"). A right answer changes nothing, a wrong one is a Hard, and after a skip the word does not come back as a card.
    z.object({ kind: z.literal('check'), check: QuickCheckSchema, card: ReviewCardSchema, practice: z.literal(true).optional() }),
  ])
  .openapi('RoundItem');
export const RoundSchema = z
  .object({
    items: z.array(RoundItemSchema), // the round: the words due today, then today's new words; some come as a quick check
    canLearnMore: z.boolean(), // a prepared new word is waiting beyond today's number: "Learn 5 more words" (the app builds before round 2)
    canContinue: z.boolean(), // when this round is done, "Continue" (POST /v1/review/next) has something: practice or new words
    cards: z.array(ReviewCardSchema), // V1 field: the card of every item. Stays until the app's V2 Review is merged.
  })
  .openapi('Round');

// Only what the app needs: due dates and flags stay on the server. imageUrl and voiceUrl are full addresses,
// sent only for a card that has them (like `meaning`).
export function cardOut(c: Context, card: ReviewCard) {
  const { imageUrl: path, voiceUrl: voice, ...rest } = card;
  return ReviewCardSchema.parse({ ...rest, canUseIt: canUseIt(), ...(path ? { imageUrl: imageUrl(publicOrigin(c), path) } : {}), ...(voice ? { voiceUrl: voiceUrl(publicOrigin(c), voice) } : {}) });
}
export const checkOut = (check: Check, card: { word: string }) => ({ id: check.id, cardId: check.cardId, type: check.type, prompt: check.prompt, ...(check.type === 'meaning' ? { word: card.word } : {}), options: check.options, answer: check.answer, optionsIn: check.optionsIn });

// Today's round as the app gets it. `first`: the word tapped on the widget is the first card. Due today = a normal
// card, moved to the front. Not due today (a hard word swiped today comes back tomorrow) = a look card: a swipe on
// it is still refused.
type Items = Item<ReviewCard & { stage: number }>[];
const todaysItems = (d: DayRound): Items => {
  const checked = new Set(d.checked);
  return d.first ? [...withChecks(d.due, d.checks, checked), ...firstRound(d.first, d.fresh, d.checks, checked)] : withChecks([...d.due, ...d.fresh], d.checks, checked);
};
const itemsOut = (c: Context, items: Items) => items.map((i) => (i.kind === 'check' ? { kind: i.kind, check: checkOut(i.check, i.card), card: cardOut(c, i.card), ...(i.practice ? { practice: true as const } : {}) } : { kind: i.kind, card: cardOut(c, i.card) }));
const uniqueCards = <T extends { card: { id: string } }>(out: T[]) => {
  const seen = new Set<string>();
  return out.map((i) => i.card).filter((card) => !seen.has(card.id) && seen.add(card.id)) as T['card'][];
};

// What is left of the kept next round, as items. A check or card that is gone (a removed word) is left out.
function openNext(d: DayRound): Items {
  if (!d.next) return [];
  const pool = new Map(d.pool.map((card) => [card.id, card]));
  const words = new Map(d.reviewed.map((card) => [card.id, card]));
  return leftOf(d.next, d.practiced, new Set(pool.keys())).flatMap((i): Items => {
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
  const inRound = new Set(items.filter((i) => i.kind === 'card').map((i) => i.card.id));
  const words = [...d.reviewed, ...items.filter((i) => i.kind === 'card' && !d.reviewed.some((r) => r.id === i.card.id)).map((i) => i.card as RoundCard)];
  return continueHas({ waiting: d.pool.filter((card) => !inRound.has(card.id)).length, words, checks: d.checks, practiced });
}
// What Review home says (docs/v2/round-2.md 6): after today's own round, both numbers are 0 and `canContinue` decides.
export function homeOut(d: DayRound) {
  const own = d.next ? [] : todaysItems(d);
  const left = d.next ? openNext(d) : own;
  return { newCount: d.next ? 0 : d.fresh.length, dueCount: d.next ? 0 : d.due.length, canContinue: (d.next ? left.length > 0 : false) || canContinue(d, left) };
}

// "Continue": the next round. The kept one while it is not finished, else a new one: practice of the round before
// (Hard first) mixed with 5 new words (a spare word first). Before today's own round is done: that round, as it is.
export async function nextOut(c: Context, store: CardsStore, userId: string, now: Date, today: ReviewDay) {
  if (!store.day || !store.startNext) return roundOut(c, store, userId, now, today);
  for (let attempt = 0; attempt < 3; attempt++) {
    const d = await store.day(userId, now, today);
    if (!d.next && d.due.length + d.fresh.length > 0) return roundOut(c, store, userId, now, today);
    let items = openNext(d);
    if (items.length === 0) {
      const fresh = sparesFirst(d.pool, new Set(d.spareIds), NEXT_NEW);
      items = nextItems(practiceOf(d.reviewed, d.checks, d.practiced), fresh);
      if (items.length > 0) {
        const next: NextRound = { n: (d.next?.n ?? 1) + 1, items: items.map((i) => (i.kind === 'check' ? { cardId: i.card.id, checkId: i.check.id, type: i.check.type } : { cardId: i.card.id })) };
        // Another call made this round at the same moment: read it.
        if (!(await store.startNext(userId, today.day, next.n - 1, next, Math.max(0, fresh.length - d.room)))) continue;
      }
    }
    const out = itemsOut(c, items);
    return { items: out, canLearnMore: false, canContinue: items.length > 0 && canContinue(d, items), cards: uniqueCards(out) };
  }
  return { items: [], canLearnMore: false, canContinue: false, cards: [] };
}

export async function roundOut(c: Context, store: CardsStore, userId: string, now: Date, today: ReviewDay, opts: { deckId?: string; first?: string } = {}) {
  let items: Items;
  let canLearnMore = false;
  let more = false;
  if (store.day) {
    const d = await store.day(userId, now, today, opts.deckId);
    items = todaysItems(d);
    canLearnMore = d.more;
    more = homeOut(d).canContinue;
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
  return { items: out, canLearnMore, canContinue: more, cards: uniqueCards(out) };
}
