// What the Kai tab starts with when another screen opens it. Handed over in memory, like a deck idea from the word
// plan (`src/new-words/pending.ts`): the tab takes it once, when it shows.
// - 'deck': "+ New deck" on Decks (Figma D1) opens the tab with "Make your own deck" started.
// - a word: the round Kai button on a review card (V3, docs/product.md 7.0). Kai knows which card it was and offers:
//   make a sentence, more examples, or any question.
export type KaiStart = 'deck' | { kind: 'word'; cardId: string; word: string };
let start: KaiStart | null = null;
export const startKaiDeck = () => {
  start = 'deck';
};
export const startKaiWord = (cardId: string, word: string) => {
  start = { kind: 'word', cardId, word };
};
export function takeKaiStart() {
  const was = start;
  start = null;
  return was;
}
