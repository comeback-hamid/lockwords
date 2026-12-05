import type { components } from '@/api/schema';

// The V2 review shapes (docs/v2/contract.md, section 5), from the server's OpenAPI file.
type ReviewCard = components['schemas']['ReviewCard'];
export type QuickCheck = components['schemas']['QuickCheck'];
// A round's item: a word card, or a quick check. A check carries its word's card too: after a skip that card is
// shown as a normal card.
// `practice` (round 2): a check of a word from the round before. It looks like every check; a skipped one does not
// come back as a card.
export type RoundItem = components['schemas']['RoundItem'] & { practice?: boolean };
export type CheckItem = Extract<RoundItem, { kind: 'check' }>;
// `canContinue` (round 2): "Continue" has something: `POST /v1/review/next` gives a round.
// `newWordsDone`, `wordsMaking` (round 4, R9; docs/v2/contract.md 5): today's new words are used up / the next deck is
// still being made. Named here until R9's OpenAPI file is merged; an older server leaves them out.
export type Round = Omit<components['schemas']['Round'], 'canContinue'> & { canContinue?: boolean; newWordsDone?: boolean; wordsMaking?: boolean };
export type ReviewHome = Omit<components['schemas']['ReviewHome'], 'canContinue'> & { canContinue?: boolean };
export type CheckResult = components['schemas']['CheckAnswer'];

// One name per item of a round: a card and a check of the same word are two items.
export const itemId = (item: RoundItem) => (item.kind === 'card' ? item.card.id : `check:${item.check.id}`);
export const asItems = (list: readonly (ReviewCard | RoundItem)[]): RoundItem[] => list.map((x) => ('kind' in x ? x : { kind: 'card', card: x }));

// Kai's notice (round 2, part 7; docs/v2/round-2.md): Kai saw that the new words are too easy or too hard.
// Step 1: Kai asks, with two options. Step 2: Kai changed the plan and shows the "What changed" card.
export type NoticeLine = { text: string; translation?: string };
// Round 4 (flow 2, docs/v2/contract.md 12b): `ok` is the one option of a `tell` message.
export type NoticeOption = { key: 'ok' | 'yes' | 'no'; text: string; translation?: string };
// Step 2 also brings `planChanged` (the same shape as in the Kai chat: the "What changed" card is drawn from it) and
// `changedTranslations` (the `changed` lines in the learner's own language).
// `part` (round 4, flow 2): 'tell' (Kai only tells, step 1), 'ask' (Kai asks, step 2), 'changed' (the plan changed
// after a yes). Left out by a server from before round 4: then step 1 asks and step 2 is the change (round 2).
export type KaiNotice = {
  id: string;
  kind: 'easy' | 'hard';
  step: 1 | 2;
  part?: 'tell' | 'ask' | 'changed';
  lines: NoticeLine[];
  options?: NoticeOption[];
  changed?: string[];
  changedTranslations?: string[];
  planChanged?: NonNullable<components['schemas']['KaiMessage']['planChanged']>;
};
