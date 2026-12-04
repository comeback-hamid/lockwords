import { layout, space } from '@/theme/theme';

// The room around the word card in a round inside the Review tab (Figma A3): two bars above it (the progress bar,
// then "10 words left" and Undo), a gap, the card, a gap, the row of answers, the tab bar.
// The card on the deck page uses the same numbers, so it is exactly as large as the review card (round 2, part 4).
export const roundFrame = {
  bar: space[32],
  cardTop: space[24],
  cardBottom: space[24] + space[4],
  actions: layout.minTapTarget,
  chipTop: -14, // the deck's name sits on the card's top edge
  chipLeft: space[16],
  chipHeight: 28,
} as const;
