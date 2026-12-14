import type { WordInfoStore } from '../db/word-info.js';
import { INFO_BATCH, makeInfo, type WordInfoMaker } from '../llm/word-info.js';
import { logFailure } from '../log.js';

// The word info line for cards that have none (Hamid, 2026-12-14: "old words are filled in"). The plan's card writer
// gives the info with the card (src/plan/card-content.ts). Every other card gets it here: a word made before, a deck
// made with Kai, a word added in the chat. It runs when a round is read, never waited for: one small model call for
// the learner's next 40 cards with none. A card whose fill failed is tried again a day later.
// All older words at once: scripts/word-info-backfill.ts.
export type WordInfoDeps = { store: WordInfoStore; maker: WordInfoMaker; now?: () => Date };
export const INFO_AGAIN_MS = 86_400_000;

// How many cards got their info. Never throws.
export async function healWordInfo(deps: WordInfoDeps, userId: string): Promise<number> {
  try {
    const todo = await deps.store.claim(userId, INFO_BATCH, (deps.now ?? (() => new Date()))(), INFO_AGAIN_MS);
    if (todo.length === 0) return 0;
    const made = await makeInfo(deps.maker, todo);
    await deps.store.save(made);
    return made.length;
  } catch (error) {
    logFailure('word-info', userId, error);
    return 0;
  }
}
export type WordInfoHeal = (userId: string) => Promise<number>;
export const createWordInfoHeal = (deps: WordInfoDeps): WordInfoHeal => (userId) => healWordInfo(deps, userId);
