import type { ReviewCard } from '@/api/client';

// The V2 review shapes of docs/v2/contract.md, section 5.
// TODO(B2): these come from the server's OpenAPI file once stream B2's routes are in `v2` (`npm run api:gen`).
export type QuickCheck = {
  id: string;
  cardId: string;
  type: 'gap' | 'meaning';
  prompt: string;
  word?: string | null;
  options: string[];
  answer: number;
  optionsIn: 'native' | 'target';
};
// A check item carries its word's card too: after a skip that card is shown as a normal card.
export type RoundItem = { kind: 'card'; card: ReviewCard } | { kind: 'check'; check: QuickCheck; card?: ReviewCard };
export type Round = { items: RoundItem[]; canLearnMore: boolean };
export type ReviewHome = { newCount: number; dueCount: number; fromDeckTitle?: string | null; widgetCardOpen: boolean };
export type CheckResult = { correct?: boolean | null; stage: number };

// One name per item of a round: a card and a check of the same word are two items.
export const itemId = (item: RoundItem) => (item.kind === 'card' ? item.card.id : `check:${item.check.id}`);
export const asItems = (list: readonly (ReviewCard | RoundItem)[]): RoundItem[] => list.map((x) => ('kind' in x ? x : { kind: 'card', card: x }));
