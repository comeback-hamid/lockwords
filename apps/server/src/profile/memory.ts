import { applySwipe, WAIT_DAYS } from '../review/srs.js';

// "Your memory" on the Profile tab (docs/v2/contract.md 6): how many words sit at each step of spaced repetition.
// Item 107: `byStage`, `new`, `learning` and `mastered` stay as they were for the apps that are out (byStage[0] holds
// the unseen words and the seeds together). `unseen` and `planted` tell them apart: planted[0] = seeds only.
export type Memory = { byStage: number[]; new: number; learning: number; mastered: number; gapsInDays: number[]; unseen: number; planted: number[]; waitsInDays: number[] };

const MASTERED_STAGE = 5;

// Days a word waits at stage 1 to 5. Read from the swipe rule itself, so the diagram can never say another number:
// a planted word that is remembered at the stage before waits this long at its new stage.
export function gapsInDays(now = new Date(0)): number[] {
  const at = (stage: number) => ({ stage, known: false, hard: false, dueAt: null, plantedAt: now });
  return [0, 1, 2, 3, 4].map((stage) => applySwipe(at(stage), 'got_it', now).backInDays!);
}

// `words`: every word the learner has a card for, with its stage (0 to 5) and whether it is planted. "Too easy" words are not in it.
export function memoryOf(words: { stage: number; planted: boolean }[]): Memory {
  const byStage = [0, 0, 0, 0, 0, 0];
  const planted = [0, 0, 0, 0, 0, 0];
  for (const w of words) {
    const stage = Math.max(0, Math.min(MASTERED_STAGE, Math.trunc(w.stage)));
    byStage[stage]!++;
    if (w.planted) planted[stage]!++;
  }
  const mastered = byStage[MASTERED_STAGE]!;
  return { byStage, new: byStage[0]!, learning: words.length - byStage[0]! - mastered, mastered, gapsInDays: gapsInDays(), unseen: words.filter((w) => !w.planted).length, planted, waitsInDays: [...WAIT_DAYS] };
}
