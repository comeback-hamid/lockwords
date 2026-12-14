import { track } from './index';

// The first-round tutorial (Figma T1 to T5, PR #393): each step shown, and done with the seconds it took. A step is
// done when the next one shows; the last one when the tutorial ends (Undo brings the card back). A tutorial left in
// the middle (the app closed) has no "done" for its open step. `src/app/review/round.tsx` calls this with its step.
let open: { step: number; since: number } | null = null;

export function noteTutorialStep(step: number, now = Date.now()) {
  if (open && open.step === step) return;
  if (open) track('tutorial_step_done', { step: open.step, seconds: Math.round((now - open.since) / 100) / 10 });
  open = null;
  if (step > 0) {
    track('tutorial_step_shown', { step });
    open = { step, since: now };
  }
}

export function forgetTutorialStep() {
  open = null;
}
