import type { PicturesStore } from '../app.js';
import type { LearnerPlanStore } from '../db/plan.js';
import { drawDeckPictures } from '../decks/pictures.js';
import type { WordPictureJobs } from '../decks/word-pictures.js';
import type { SheetMaker } from '../llm/deck-pictures.js';

// A deck whose picture sheet failed is drawn again by itself (docs/product.md 7.7 "Limits"). The deck is ready and in
// Review all the time: this only adds the pictures later.
// - `auto` (a planned job, or any look at the plan): after 1, 5 and 30 minutes.
// - `open` (the learner opens the deck or starts a round): the same, and after that once an hour at most.
// - 8 runs in all, then never again: a sheet the image model refuses for good must not cost money for ever.
// A run that died ("making" for 15 minutes: the server stopped while drawing) is taken like a failed one.
export type PictureTrigger = 'auto' | 'open';
const MINUTE = 60_000;
export const PICTURE_WAITS = [1 * MINUTE, 5 * MINUTE, 30 * MINUTE];
export const PICTURE_HOURLY = 60 * MINUTE;
export const PICTURE_TRIES = 8;
export const STALE_PICTURES_MS = 15 * MINUTE;

// How long after run number `runs` the next one may start. null = no more runs for this trigger.
export function picturesWait(runs: number, by: PictureTrigger): number | null {
  if (runs <= 0) return 0; // a deck from before this rule
  if (runs >= PICTURE_TRIES) return null;
  return PICTURE_WAITS[runs - 1] ?? (by === 'open' ? PICTURE_HOURLY : null);
}

// `picturesLater`: plan one more try after a wait (the real queue: a delayed job). Without it the next look does it.
// `wordPictures`: the job that draws one card's picture (decks/word-pictures.ts); with it, single cards are healed too.
export type PictureRetryDeps = { plan: LearnerPlanStore; pictures?: PicturesStore; sheetMaker?: SheetMaker; now?: () => number; picturesLater?: (deckId: string, afterMs: number) => void; wordPictures?: Pick<WordPictureJobs, 'start' | 'heal'> };

// After a run: when it failed and one more may start by itself, plan it.
export async function planNextPictures(deps: PictureRetryDeps, deckId: string): Promise<void> {
  const state = await deps.plan.picturesState(deckId);
  if (state?.status !== 'failed') return;
  const wait = picturesWait(state.tries, 'auto');
  if (wait != null) deps.picturesLater?.(deckId, wait);
}

// One deck: draw again when it is due. true = a run was made (whatever its end).
export async function retryDeckPictures(deps: PictureRetryDeps, deckId: string, by: PictureTrigger): Promise<boolean> {
  if (!deps.pictures || !deps.sheetMaker) return false;
  if (!(await deps.plan.claimPictures(deckId, by))) return false;
  await drawDeckPictures({ pictures: deps.pictures, sheetMaker: deps.sheetMaker, now: deps.now }, deckId);
  await planNextPictures(deps, deckId);
  return true;
}

// Single cards left with no picture in a deck whose own pictures are done: a word that took the place of a "Too easy"
// word, or that Kai swapped in (review/spare.ts, review/next-cards.ts), and whose one image call failed or was lost.
// Build 18 (item 124): also the cards of a deck with no run left (the 8 runs above all failed), and of a ready deck
// made with Kai. So no card that a learner can meet stays without a picture for ever.
// Each gets its small picture job again (or only the cards of `deckId`). The queue keeps it to one job an hour per
// card (`heal`); the store hands out a few cards per look. Never throws.
export async function healWordPictures(deps: PictureRetryDeps, userId: string, deckId?: string): Promise<void> {
  try {
    const jobs = deps.wordPictures;
    if (!jobs) return;
    const cards = (await deps.plan.wordsWithoutPicture(userId)).filter((c) => !deckId || c.deckId === deckId);
    for (const c of cards) await (jobs.heal ? jobs.heal(c.deckId, c.cardId) : jobs.start(c.deckId, c.cardId)).catch(() => {});
  } catch {
    // The next look tries again.
  }
}

// Every deck of the learner whose pictures failed (or only `deckId`), then the single cards with none. Never throws.
export async function retryPictures(deps: PictureRetryDeps, userId: string, by: PictureTrigger, deckId?: string): Promise<void> {
  try {
    if (deps.pictures && deps.sheetMaker) {
      const ids = (await deps.plan.failedPictures(userId)).filter((id) => !deckId || id === deckId);
      await Promise.all(ids.map((id) => retryDeckPictures(deps, id, by)));
    }
  } catch {
    // The next look tries again.
  }
  await healWordPictures(deps, userId, deckId);
}
