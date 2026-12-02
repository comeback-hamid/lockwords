import { z } from '@hono/zod-openapi';
import type { Context } from 'hono';

import type { CardsStore, ReviewCard } from '../app.js';
import { imageUrl, publicOrigin } from '../routes/pictures.js';
import { voiceUrl } from '../voice/routes.js';
import type { ReviewDay } from './day.js';
import { firstRound, withChecks, type Check, type Item } from './round.js';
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
  .union([z.object({ kind: z.literal('card'), card: ReviewCardSchema }), z.object({ kind: z.literal('check'), check: QuickCheckSchema, card: ReviewCardSchema })])
  .openapi('RoundItem');
export const RoundSchema = z
  .object({
    items: z.array(RoundItemSchema), // the round: the words due today, then today's new words; some come as a quick check
    canLearnMore: z.boolean(), // a prepared new word is waiting beyond today's number: "Learn 5 more words"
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
export async function roundOut(c: Context, store: CardsStore, userId: string, now: Date, today: ReviewDay, opts: { deckId?: string; first?: string } = {}) {
  let items: Item<ReviewCard & { stage: number }>[];
  let canLearnMore = false;
  if (store.day) {
    const d = await store.day(userId, now, today, opts.deckId);
    const checked = new Set(d.checked);
    items = d.first ? [...withChecks(d.due, d.checks, checked), ...firstRound(d.first, d.fresh, d.checks, checked)] : withChecks([...d.due, ...d.fresh], d.checks, checked);
    canLearnMore = d.more;
  } else {
    // A store with no history (some tests): every card it gives, as cards.
    items = (await store.round(userId, now, today, opts.deckId)).map((card) => ({ kind: 'card' as const, card }));
  }
  let out = items.map((i) => (i.kind === 'check' ? { kind: i.kind, check: checkOut(i.check, i.card), card: cardOut(c, i.card) } : { kind: i.kind, card: cardOut(c, i.card) }));
  const { first } = opts;
  if (first !== undefined && isUuid(first)) {
    const mine = out.find((i) => i.card.id === first);
    if (mine) out = [{ kind: 'card', card: mine.card }, ...out.filter((i) => i.card.id !== first)];
    else {
      const card = await store.get(userId, first);
      if (card && !card.known) out = [{ kind: 'card', card: { ...cardOut(c, card), lookOnly: true } }, ...out];
    }
  }
  const seen = new Set<string>();
  const cards = out.map((i) => i.card).filter((card) => !seen.has(card.id) && seen.add(card.id));
  return { items: out, canLearnMore, cards };
}
