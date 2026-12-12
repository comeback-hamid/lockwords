import type { GardenWordState } from '@/garden/event';

// b20-practice-minutes (2B): the practice screen is one stream of cards; the learner never sees rounds. (Round 4 cut
// the server's list into rounds of 10 to 15 here; that rule is gone.) These are the small types the stream keeps.

// What the learner did in this session, one entry per swipe or answer (Undo takes the last one back).
// `kind`: a word card swiped while new ('new'), a word card of a word seen before ('review'), any quick check answered
// ('practice'). `right`: a check's answer. `key` is the item's id (src/review/types.ts, `itemId`).
// `easy`: a new word swiped Too easy. It is replaced, not planted, so the end cards do not list it (item 126).
// `word`, and the word's garden state `before` the answer and `after` its save: the end cards' plants.
export type Done = { key: string; cardId: string; kind: 'new' | 'review' | 'practice'; right?: boolean; easy?: boolean; word?: string; before?: GardenWordState; after?: GardenWordState };

// What the server said with its last answer (docs/v2/contract.md 5): whether a next answer has something, whether
// today's new words are used up, whether the next deck is still being made. Left out by an older server.
export type RoundInfo = { canContinue?: boolean; newWordsDone?: boolean; wordsMaking?: boolean };

// The streak shows from 2 days (the streak card in the round).
export const STREAK_FROM = 2;
