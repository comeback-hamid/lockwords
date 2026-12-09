import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { TutorialHint, type TutorialStep } from '@/review/tutorial';
import { card as tokens } from '@/theme/theme';

// Walkthrough 2026-12-08: the green hint of step 2 sat on the word ("el agua") and the one of step 3 on the speaker.
// On the card's back the word and the speaker sit right under the picture. The side hints must sit on the picture,
// even when a long text makes the picture as short as it can get.
function hintBox(step: TutorialStep) {
  // The hint's place is the nearest box around the round button that has a position.
  let place = screen.getByTestId('tutorial-hint').parent;
  while (place && StyleSheet.flatten(place.props.style)?.position !== 'absolute') place = place.parent;
  return StyleSheet.flatten(place?.props.style) as { top?: string | number; marginTop?: number; height?: number };
}

const pct = (v: string | number | undefined) => (typeof v === 'string' && v.endsWith('%') ? parseFloat(v) : NaN);

describe('tutorial hint place', () => {
  it.each([2, 3] as TutorialStep[])('step %i: the side hint is centered on the shortest back picture, above the word and the speaker', async (step) => {
    await render(<TutorialHint step={step} onMove={() => {}} />);
    const box = hintBox(step);
    const least = pct(tokens.pictureBackLeast);
    expect(least).toBeGreaterThan(0);
    // The hint's middle is its top (it is pulled up by half its height): in the upper half of the shortest picture.
    expect(pct(box.top)).toBeLessThanOrEqual(least / 2);
    expect(box.marginTop).toBe(-(box.height ?? 0) / 2);
  });
});
