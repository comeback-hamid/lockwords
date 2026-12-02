import { applySwipe } from '../review/srs.js';

// "Your memory" on the Profile tab (docs/v2/contract.md 6): how many words sit at each step of spaced repetition.
export type Memory = { byStage: number[]; new: number; learning: number; mastered: number; gapsInDays: number[] };

const MASTERED_STAGE = 5;

// Days a word waits at stage 1 to 5. Read from the swipe rule itself, so the diagram can never say another number:
// Hard puts a word at stage 1, and each good review after it moves the word one stage up.
export function gapsInDays(now = new Date(0)): number[] {
  const at = (stage: number) => ({ stage, known: false, hard: false, dueAt: null });
  return [applySwipe(at(0), 'hard', now).backInDays!, ...[1, 2, 3, 4].map((stage) => applySwipe(at(stage), 'got_it', now).backInDays!)];
}

// `stages`: the stage of every word the learner has a card for (0 = new, 1 to 5). "Too easy" words are not in it.
export function memoryOf(stages: number[]): Memory {
  const byStage = [0, 0, 0, 0, 0, 0];
  for (const stage of stages) byStage[Math.max(0, Math.min(MASTERED_STAGE, Math.trunc(stage)))]!++;
  const mastered = byStage[MASTERED_STAGE]!;
  return { byStage, new: byStage[0]!, learning: stages.length - byStage[0]! - mastered, mastered, gapsInDays: gapsInDays() };
}
