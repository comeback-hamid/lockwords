import { render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { getAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { SkipHint } from '@/review/skip-hint';

// Figma V3 PR1 / PR3: under a quick check the quiet line says "Swipe to skip"; while the check is dragged it says
// "Skipped · it comes back as a normal card" instead. The two lines cross-fade with the drag (the round's `lead`).
function Hint({ drag }: { drag: number }) {
  const lead = useSharedValue(0);
  useEffect(() => {
    lead.set(drag);
  });
  return <SkipHint lead={lead} />;
}

// Reanimated's types are those of its web no-op; under jest it returns the view's current animated style.
const animatedStyle = getAnimatedStyle as unknown as (view: unknown) => { opacity?: number };
const opacity = (id: string) => animatedStyle(screen.getByTestId(id, { includeHiddenElements: true })).opacity;

test('at rest: "Swipe to skip" shows, the skipped line does not', async () => {
  await render(<Hint drag={0} />);
  expect(screen.getByText('Swipe to skip')).toBeOnTheScreen();
  expect(screen.getByText('Skipped · it comes back as a normal card', { includeHiddenElements: true })).toBeTruthy();
  expect(opacity('skip-hint-rest')).toBe(1);
  expect(opacity('skip-hint-moving')).toBe(0);
});

test('while dragged: the skipped line shows instead', async () => {
  const { rerender } = await render(<Hint drag={0} />);
  await rerender(<Hint drag={1} />);
  expect(opacity('skip-hint-rest')).toBe(0);
  expect(opacity('skip-hint-moving')).toBe(1);
});
