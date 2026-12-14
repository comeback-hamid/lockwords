import type { TutorialStep } from '@/review/tutorial';
import { tutorial } from '@/theme/theme';

// The first-round tutorial's "invite" (Figma T1 to T4, Hamid 2026-12-14): the card moves a little toward the move the
// step waits for and springs back, every 2 s, until the learner does it. Step 1 starts to turn the card (the flip).
// The way never depends on the app's language: left is Hard in every language, also right to left.
export type Nudge = 'flip' | 'hard' | 'got_it' | 'too_easy';

const BY_STEP: Record<TutorialStep, Nudge | null> = { 1: 'flip', 2: 'hard', 3: 'got_it', 4: 'too_easy', 5: null };
export const nudgeOf = (step: TutorialStep): Nudge | null => BY_STEP[step];

// Where the card is at `p` (0 = at rest, 1 = the full nudge; the spring back goes a little past 0). `+ 0` keeps -0 out.
export function nudgeOffset(kind: Nudge | null, p: number): { x: number; y: number; rotate: number; rotateY: number } {
  'worklet';
  const side = kind === 'hard' ? -1 : kind === 'got_it' ? 1 : 0;
  return {
    x: side * tutorial.nudge * p + 0,
    y: (kind === 'too_easy' ? -tutorial.nudgeUp * p : 0) + 0,
    rotate: side * tutorial.tilt * p + 0,
    rotateY: (kind === 'flip' ? -tutorial.tease * p : 0) + 0,
  };
}
