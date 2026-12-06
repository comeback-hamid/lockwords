// "+ New deck" on Decks (Figma D1) opens the Kai tab with "Make your own deck" started. Handed over in memory, like
// a deck idea from the word plan (`src/new-words/pending.ts`): the tab takes it once, when it shows.
let start: 'deck' | null = null;
export const startKaiDeck = () => {
  start = 'deck';
};
export function takeKaiStart() {
  const was = start;
  start = null;
  return was;
}
