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
// newWordsDone and wordsMaking (round 4, R9): optional here so a round made by the app (tests, kept rounds) needs none.
export type Round = Omit<components['schemas']['Round'], 'canContinue' | 'newWordsDone' | 'wordsMaking'> & { canContinue?: boolean; newWordsDone?: boolean; wordsMaking?: boolean };
export type ReviewHome = Omit<components['schemas']['ReviewHome'], 'canContinue'> & { canContinue?: boolean };
export type CheckResult = components['schemas']['CheckAnswer'];
// V3 batch 3: Kai's short verdict on a Make a sentence check, and the better sentence when one is needed.
export type SentenceFeedback = components['schemas']['SentenceFeedback'];

// One name per item of a round: a card and a check of the same word are two items.
export const itemId = (item: RoundItem) => (item.kind === 'card' ? item.card.id : `check:${item.check.id}`);
export const asItems = (list: readonly (ReviewCard | RoundItem)[]): RoundItem[] => list.map((x) => ('kind' in x ? x : { kind: 'card', card: x }));

// Kai's notice (round 2, part 7; docs/v2/round-2.md): Kai saw that the new words are too easy or too hard.
// Step 1: Kai asks, with two options. Step 2: Kai changed the plan and shows the "What changed" card.
export type NoticeLine = { text: string; translation?: string };
// Round 4 (flow 2, docs/v2/contract.md 12b): `ok` is the one option of a `tell` message. b20 (flow 3): `plan` is
// "Change my plan" of the first-round message about right; it goes to Kai's chat as text, never to the reply route.
export type NoticeOption = { key: 'ok' | 'yes' | 'no' | 'plan'; text: string; translation?: string };
// Step 2 also brings `planChanged` (the same shape as in the Kai chat: the "What changed" card is drawn from it) and
// `changedTranslations` (the `changed` lines in the learner's own language).
// `part` (round 4, flow 2): 'tell' (Kai only tells), 'ask' (Kai asks), 'changed' (the plan changed after a yes).
// Left out by a server from before round 4: then step 1 asks and step 2 is the change (round 2).
export type KaiNotice = {
  id: string;
  part?: 'tell' | 'ask' | 'changed';
  kind: 'easy' | 'hard' | 'fit'; // fit (b20, flow 3): the first round was about right
  firstRound?: true; // b20: Kai's message after the first 10 new words
  step: 1 | 2;
  lines: NoticeLine[];
  options?: NoticeOption[];
  changed?: string[];
  changedTranslations?: string[];
  planChanged?: NonNullable<NonNullable<components['schemas']['KaiNotice']>['planChanged']>;
};
