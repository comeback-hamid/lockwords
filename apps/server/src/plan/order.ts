// The order rules of a learner's plan. Pure functions over the learner's decks (src/db/plan.ts reads them).
export type PlanCard = { stage: number; known: boolean; reviewed: boolean; planted?: boolean }; // planted: the learner met the word (a seed counts)
export type PlanRow = {
  id: string;
  title: string;
  titleTranslation: string | null;
  kind: 'plan' | 'own' | 'random';
  state: 'skeleton' | 'preparing' | 'ready';
  position: number | null;
  createdAt: Date;
  pictureId: string | null; // the picture of the deck's first word that has one
  ownPictureId?: string | null; // the deck's own picture (src/plan/own-pictures.ts)
  words?: string[]; // the deck's words: the closest library picture is picked by them (src/plan/deck-picture.ts)
  cards: PlanCard[];
};

export const isStarted = (d: PlanRow) => d.cards.some((c) => c.reviewed);
// Is the word a plant (item 107)? A seed counts. A row with no `planted` (older callers): a stage above 0.
export const isMet = (c: PlanCard) => c.planted === true || c.stage > 0;
// Every word was met at least once (or marked Too easy): the learner is done with this deck's new words.
export const isFinished = (d: PlanRow) => d.cards.length > 0 && d.cards.every((c) => isMet(c) || c.known);

const byAge = (a: PlanRow, b: PlanRow) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id);
// The plan's own order: decks with a place, then decks that have none yet.
export const placed = (rows: PlanRow[]) =>
  rows.filter((d) => d.kind !== 'random').sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || byAge(a, b));
// What the Decks tab shows: single-word decks first, then the plan.
export const listed = (rows: PlanRow[]) => [...rows.filter((d) => d.kind === 'random').sort(byAge), ...placed(rows)];

// The deck the learner's new words come from now: the first one in the plan that still has a new word.
export const deckInUse = (rows: PlanRow[]) => placed(rows).find((d) => !isFinished(d)) ?? null;

// Only the deck in use and the next two are kept ready (docs/product.md 7.2). These are the ones still to prepare.
export const KEPT_READY = 2;
export function toPrepare(rows: PlanRow[]): PlanRow[] {
  const open = placed(rows).filter((d) => !isFinished(d));
  return open.slice(0, 1 + KEPT_READY).filter((d) => d.kind === 'plan' && d.state === 'skeleton');
}
// The same decks that are "preparing" now. The store takes one again only when its job died (db/plan.ts claim).
export function beingPrepared(rows: PlanRow[]): PlanRow[] {
  const open = placed(rows).filter((d) => !isFinished(d));
  return open.slice(0, 1 + KEPT_READY).filter((d) => d.kind === 'plan' && d.state === 'preparing');
}

// Where a new own deck goes: right after the deck in use (first when there is none).
export function placeAfterInUse(rows: PlanRow[], ownIds: string[]): string[] {
  const order = placed(rows).filter((d) => d.position != null && !ownIds.includes(d.id)).map((d) => d.id);
  const inUse = deckInUse(rows.filter((d) => !ownIds.includes(d.id)));
  const at = inUse ? order.indexOf(inUse.id) + 1 : 0;
  return [...order.slice(0, at), ...ownIds, ...order.slice(at)];
}

// A new order from the learner. A started deck keeps its place; every deck of the plan is named once.
export function checkOrder(rows: PlanRow[], deckIds: string[]): 'ok' | 'bad_order' | 'deck_started' {
  const now = placed(rows);
  if (deckIds.length !== now.length || new Set(deckIds).size !== deckIds.length || !now.every((d) => deckIds.includes(d.id))) return 'bad_order';
  return now.every((d, at) => !isStarted(d) || deckIds[at] === d.id) ? 'ok' : 'deck_started';
}

// "Random words · December", then "Random words · December 2": named by the month the deck was started in.
export function randomTitles(rows: PlanRow[]): Map<string, string> {
  const perMonth = new Map<string, number>();
  const out = new Map<string, string>();
  for (const d of rows.filter((r) => r.kind === 'random').sort(byAge)) {
    const month = d.createdAt.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
    const stamp = `${d.createdAt.getUTCFullYear()}-${month}`;
    const n = (perMonth.get(stamp) ?? 0) + 1;
    perMonth.set(stamp, n);
    out.set(d.id, `Random words · ${month}${n > 1 ? ` ${n}` : ''}`);
  }
  return out;
}

// The number on the band ("Your next 547 words"): the words of every deck in the list (no spares, no "Too easy" words),
// exact. The garden under the band counts the same words (one plant per word), so the two always add up (walkthrough
// 2026-12-08: the band said 500, rounded to 50, and the garden 495). It follows the plan when decks come and go. Never
// under what is learned, so the bar can be full and never says "580 of 574". With no deck yet (the plan is being made)
// it is the 1,000 of the promise.
export const GOAL_DEFAULT = 1000;
export function goalWords(planWords: number, learnedWords: number): number {
  if (planWords <= 0) return GOAL_DEFAULT;
  return Math.max(planWords, learnedWords);
}
