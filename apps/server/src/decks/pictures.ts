import type { PicturesStore } from '../app.js';
import { gridFor, sheetSizes, SINGLE, type PictureItem, type SheetMaker } from '../llm/deck-pictures.js';
import { cutSheet, cutSingle } from './cut-sheet.js';
import { logFailure } from '../log.js';
import { FAST_FAILURE_MS } from './jobs.js';

// The pictures of a deck, made right after its words. The deck is already ready and in Review: this only adds pictures.
// A failed run loses nothing: the deck keeps its words, its cards have no picture, and the status says "failed".
export type PictureTodo = PictureItem & { cardId: string };
export type PictureDeps = { pictures: PicturesStore; sheetMaker: SheetMaker; now?: () => number };

// One sheet: draw, cut, save. One more try only when the first one failed fast (like the words, vocab-engine 2.4).
// One item alone is not a sheet: it is one small image (a single word, decks/word-pictures.ts).
export async function drawSheet({ pictures, sheetMaker, now = Date.now }: PictureDeps, deckId: string, items: PictureTodo[]): Promise<boolean> {
  const single = items.length === 1;
  const grid = single ? SINGLE : gridFor(items.length);
  const once = async () => {
    const sheet = await sheetMaker.sheet(items, grid);
    const cut = single ? [await cutSingle(sheet)] : await cutSheet(sheet, grid, items.length);
    await pictures.save(deckId, items.map((item, i) => ({ cardId: item.cardId, data: cut[i]! })));
  };
  const started = now();
  try {
    await once();
    return true;
  } catch (error) {
    // The reason is kept (the model's status, a time-out, a sheet that could not be cut): before, nobody could tell why.
    logFailure('deck-pictures', deckId, error);
    if (now() - started >= FAST_FAILURE_MS) return false;
    return once().then(() => true, (again) => (logFailure('deck-pictures (second try)', deckId, again), false));
  }
}

// The sheets for these cards, all at the same time. true = every sheet was saved.
async function drawAll(deps: PictureDeps, deckId: string, todo: PictureTodo[]): Promise<boolean> {
  let at = 0;
  const sheets = todo.length ? sheetSizes(todo.length).map((size) => todo.slice(at, (at += size))) : [];
  const done = await Promise.all(sheets.map((items) => drawSheet(deps, deckId, items))); // more than one sheet: at the same time
  return done.every(Boolean);
}

// faster-plan (2026-12-12): the first deck of a new plan starts its pictures from the card content in memory, before
// the cards are checked and saved. Draws and saves only: the deck's picture status is left to drawDeckPictures, which
// runs after and draws only what is still missing. Never throws.
export async function drawItems(deps: PictureDeps, deckId: string, items: PictureTodo[]): Promise<void> {
  await drawAll(deps, deckId, items).catch(() => false);
}

// Never throws. Draws the cards that have no picture yet, so a job that runs twice draws nothing twice.
export async function drawDeckPictures(deps: PictureDeps, deckId: string): Promise<void> {
  try {
    const todo = await deps.pictures.todo(deckId);
    await deps.pictures.finish(deckId, (await drawAll(deps, deckId, todo)) ? 'ready' : 'failed');
  } catch {
    await deps.pictures.finish(deckId, 'failed').catch(() => {});
  }
}
