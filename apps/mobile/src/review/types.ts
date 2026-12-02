import type { components } from '@/api/schema';

// The V2 review shapes (docs/v2/contract.md, section 5), from the server's OpenAPI file.
type ReviewCard = components['schemas']['ReviewCard'];
export type QuickCheck = components['schemas']['QuickCheck'];
// A round's item: a word card, or a quick check. A check carries its word's card too: after a skip that card is
// shown as a normal card.
export type RoundItem = components['schemas']['RoundItem'];
export type CheckItem = Extract<RoundItem, { kind: 'check' }>;
export type Round = components['schemas']['Round'];
export type ReviewHome = components['schemas']['ReviewHome'];
export type CheckResult = components['schemas']['CheckAnswer'];

// One name per item of a round: a card and a check of the same word are two items.
export const itemId = (item: RoundItem) => (item.kind === 'card' ? item.card.id : `check:${item.check.id}`);
export const asItems = (list: readonly (ReviewCard | RoundItem)[]): RoundItem[] => list.map((x) => ('kind' in x ? x : { kind: 'card', card: x }));
