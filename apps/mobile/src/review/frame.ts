import { layout, space } from '@/theme/theme';

// The room around the word card in a round inside the Review tab (V3, Figma Review R1 to R5): the top bar (row 1: the
// progress bar and the streak flame; row 2: Undo, the deck link, the speaker), a gap, the card, a gap, the swipe help,
// the tab bar. The card on the deck page uses the same numbers, so it is exactly as large as the review card.
export const roundFrame = {
  streakRow: 23,
  rowGap: 10,
  controls: 44, // Undo and the speaker: round, 44 × 44
  topBar: 23 + 10 + 44,
  track: 8, // the progress bar's height
  flame: 22,
  cardTop: space[12],
  cardBottom: space[24],
  actions: layout.minTapTarget,
  // The deck page's card (src/decks/card-back.tsx) still has the V2 room above it (two bars) and the deck's name on
  // its top edge. The Decks batch moves it to `topBar`, so it is again exactly as large as the review card.
  bar: space[32],
  chipTop: -14,
  chipLeft: space[16],
  chipHeight: 28,
} as const;
