// SRS and plant growth (Hamid, 2026-12-09, item 107; docs/product.md 7.5). A word the learner has not met is not a
// plant yet: it shows the empty pot (b20; it was a soil dot). Meeting it plants a seed; it grows one stage each time it is remembered after
// its wait. The server says which is which with fields an older server does not send (`planted`, `growth`,
// `plantedWords`); without them the app shows what it showed before (a seed for every new word).
type Word = { stage: number; planted?: boolean; known?: boolean };

// Not planted yet. An older server says nothing: no word is "unseen" then.
export const isUnseen = (word: Word) => word.planted === false;

// A word the learner meets for the first time in this round (the round card counts it as planted). An older server
// says nothing: a word at stage 0 is new, as before.
export const isNewWord = (word: Word) => (word.planted === undefined ? word.stage === 0 : !word.planted);

// A deck of the plan: how many of its words are planted and how many are still to go. null = an older server.
type DeckGrowth = { growth?: number[]; planted?: number; stages: number[] };
export function deckGrowth(deck: DeckGrowth): { planted: number; toGo: number } | null {
  if (!deck.growth) return null;
  const planted = deck.planted ?? deck.growth.filter((g) => g >= 0).length;
  return { planted, toGo: Math.max(0, deck.growth.length - planted) };
}

// The stages of a deck's words for a garden or a row of plants: -1 = not planted yet.
export const growthOf = (deck: DeckGrowth): number[] => deck.growth ?? deck.stages;

// The whole plan: planted words and words to go. null = an older server.
type PlanGrowth = { goalWords: number; plantedWords?: number };
export function planGrowth(plan: PlanGrowth): { planted: number; toGo: number } | null {
  if (plan.plantedWords === undefined) return null;
  return { planted: plan.plantedWords, toGo: Math.max(0, plan.goalWords - plan.plantedWords) };
}

// The words of a deck page: planted and to go. null = an older server (no word says `planted`).
export function wordsGrowth(words: Word[]): { planted: number; toGo: number } | null {
  if (!words.some((w) => w.planted !== undefined)) return null;
  const planted = words.filter((w) => w.planted).length;
  return { planted, toGo: words.length - planted };
}

// Did a save move the word up a stage? (the small grow animation in the round)
export const grewTo = (before: Word, after: { stage: number }): number | null => (!isUnseen(before) && after.stage > before.stage ? after.stage : null);
