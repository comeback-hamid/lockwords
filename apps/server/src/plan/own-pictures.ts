import type { LearnerPlanStore } from '../db/plan.js';
import { cutSheet, cutSingle } from '../decks/cut-sheet.js';
import { gridFor, sheetSizes, SINGLE, type SheetMaker } from '../llm/deck-pictures.js';
import { logFailure } from '../log.js';
import { deckPictureItem, type PictureLibrary } from './deck-picture.js';

// A deck's own picture (docs/v2/round-2.md part 2). A deck that is only this learner's (a new topic from tailoring, a
// Kai plan change, an own deck, a plan made without a template) shows the closest library picture at once
// (deck-picture.ts). Here its own picture is drawn in the background and takes that place. Nobody waits for it.
// - All of a learner's decks that need one are drawn together: 20 on one sheet (one image call), one deck alone as one
//   small image. The same look and the same call as a deck's word pictures.
// - A deck whose title is in the library is never drawn: it has its picture.
// - A failed drawing keeps the closest picture. It is tried again on a later look at the plan, after a wait, and
//   OWN_PICTURE_TRIES times in all: a picture the image model refuses for good must not cost money for ever.
export const OWN_PICTURE_TRIES = 3;
export const OWN_PICTURE_WAIT_MS = 10 * 60_000;
export const OWN_PER_SHEET = 20;

export type OwnPictureDeps = { plan: LearnerPlanStore; deckSheetMaker?: SheetMaker; deckPictures?: PictureLibrary };

// Never throws. Safe to call on every look at the plan: a deck is claimed before any drawing.
export async function drawOwnPictures(deps: OwnPictureDeps, userId: string): Promise<void> {
  const maker = deps.deckSheetMaker;
  if (!maker) return;
  try {
    if (!(await deps.plan.status(userId))) return; // a V1 learner has no plan: nothing shows a deck picture
    const todo = (await deps.plan.ownPicturesTodo(userId)).filter((d) => !deps.deckPictures?.exact(d.title));
    if (!todo.length) return;
    const claimed = new Set(await deps.plan.claimOwnPictures(todo.map((d) => d.id)));
    const mine = todo.filter((d) => claimed.has(d.id));
    if (!mine.length) return;
    let at = 0;
    const sheets = sheetSizes(mine.length, OWN_PER_SHEET).map((size) => mine.slice(at, (at += size)));
    await Promise.all(
      sheets.map(async (decks) => {
        try {
          const single = decks.length === 1;
          const grid = single ? SINGLE : gridFor(decks.length);
          const sheet = await maker.sheet(decks.map((d) => deckPictureItem(d.title, d.situation)), grid);
          const cut = single ? [await cutSingle(sheet)] : await cutSheet(sheet, grid, decks.length);
          await deps.plan.saveOwnPictures(decks.map((d, i) => ({ deckId: d.id, data: cut[i]! })));
        } catch (error) {
          logFailure('deck-own-pictures', userId, error); // the closest picture stays; a later look tries again
        }
      }),
    );
  } catch (error) {
    logFailure('deck-own-pictures', userId, error);
  }
}
