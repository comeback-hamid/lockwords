// What a review round holds (docs/product.md 7.2 "V2 changes", docs/v2/contract.md 5). Pure: everything is passed in.
// A round is the words due today, then today's new words. Some items are a quick check in place of a card.
export const WORDS_PER_DAY = 10; // a learner with no profile
export const MORE_WORDS = 5; // "Learn 5 more words"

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

export type Check = { id: string; cardId: string; type: 'gap' | 'meaning'; prompt: string; options: string[]; answer: number; optionsIn: 'native' | 'target' };
export type Item<C> = { kind: 'card'; card: C } | { kind: 'check'; card: C; check: Check };
type RoundCard = { id: string; stage: number; lastKind?: string | null };

// Decided (B2, 2026-12-02): pick the meaning while the word is young (stage 1 and 2), fill the gap from stage 3.
export const checkType = (stage: number): Check['type'] => (stage >= 3 ? 'gap' : 'meaning');
const pick = (checks: Check[] | undefined, type: Check['type']) => checks?.find((c) => c.type === type) ?? checks?.[0];

const EVERY = 5; // at most 1 check in every 5 items
// Only a word whose last review was a Got it swipe can come as a check: after a check answer, a Hard or a sentence
// the learner sees the card again first.
const GOT_IT = ['got_it', 'easy'];

// A normal round. A check takes the place of its card, and needs 4 other items before it since the start of the
// round or the last check. `checkedToday`: words whose check was answered or skipped today; they come as cards.
export function withChecks<C extends RoundCard>(cards: C[], checks: Map<string, Check[]>, checkedToday: Set<string>): Item<C>[] {
  let since = 0;
  return cards.map((card) => {
    const check = since >= EVERY - 1 && card.stage > 0 && GOT_IT.includes(card.lastKind ?? '') && !checkedToday.has(card.id) ? pick(checks.get(card.id), checkType(card.stage)) : undefined;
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
