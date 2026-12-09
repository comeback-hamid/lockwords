// What the Kai tab starts with when another screen opens it. Handed over in memory, like a deck idea from the word
// plan (`src/new-words/pending.ts`): the tab takes it once, when it shows.
// - 'deck': "+ New deck" on Decks (Figma D1) opens the tab with "Make your own deck" started.
// - a word: the round Kai button on a review card (V3, docs/product.md 7.0). Kai knows which card it was and offers:
//   make a sentence, more examples, or any question.
//   The card's translation and stage go with it for the word chip under Kai's line (Figma A6).
// - 'notice': Kai has a message after a round (build 18, item 114). The Review tab sends the learner here, and Kai says
//   the message in the chat (`useNoticeTalk`). The message itself is in its store (`src/review/kai-notice.ts`).
// Build 18 (item 116): for each of the three, Kai types first (the dots), then says one line, then the options show.
export type KaiWordInfo = { translation?: string | null; stage?: number };
export type KaiStart = 'deck' | 'notice' | ({ kind: 'word'; cardId: string; word: string } & KaiWordInfo);
let start: KaiStart | null = null;
export const startKaiDeck = () => {
  start = 'deck';
};
export const startKaiNotice = () => {
  start = 'notice';
};
export const startKaiWord = (cardId: string, word: string, info: KaiWordInfo = {}) => {
  start = { kind: 'word', cardId, word, ...info };
};
export function takeKaiStart() {
  const was = start;
  start = null;
  return was;
}
