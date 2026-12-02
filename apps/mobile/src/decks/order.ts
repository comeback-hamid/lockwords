import type { PlanDeck } from '@/api/client';

// Which decks may move in Edit, and where to. The server has the last word (PUT /v1/plan/order); these rules only
// keep the learner from making a move it would refuse.

// Single-word decks always come first, and a started deck keeps its place.
export const canMove = (deck: Pick<PlanDeck, 'kind' | 'started'>) => deck.kind !== 'random' && !deck.started;

// The first and last place the deck at `index` may be dropped: the run of movable decks around it.
// A move past a started deck would change that deck's place, and the server refuses it.
export function moveRange(decks: Pick<PlanDeck, 'kind' | 'started'>[], index: number): [number, number] {
  if (!decks[index] || !canMove(decks[index])) return [index, index];
  let lo = index;
  let hi = index;
  while (lo > 0 && canMove(decks[lo - 1]!)) lo--;
  while (hi < decks.length - 1 && canMove(decks[hi + 1]!)) hi++;
  return [lo, hi];
}

export function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item === undefined) return list;
  next.splice(to, 0, item);
  return next;
}

// What the server wants for a new order: every plan and own deck once, no single-word deck.
export const orderIds = (decks: Pick<PlanDeck, 'id' | 'kind'>[]) => decks.filter((d) => d.kind !== 'random').map((d) => d.id);
