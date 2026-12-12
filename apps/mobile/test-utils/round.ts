import { screen } from '@testing-library/react-native';

import { getRound } from '@/review/round-store';

// b20-practice-minutes (2B): the practice screen has no progress bar (the practice clock took its place) and no
// "N words left". Tests read how many items are left in the stream from the round store, while the stack is on screen.
// (Round 4 read the bar's value; that bar is gone.)
export function itemsLeft(): number {
  screen.getByTestId('review-round');
  const { items, index } = getRound();
  return items.length - index;
}
