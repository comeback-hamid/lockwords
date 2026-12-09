import { rankOf } from '../plan/level.js';

// Too easy (item 107, point 6; Hamid, 2026-12-09): the word leaves its deck and a HARDER word takes its place.
// A deck's spare words are written above the deck's level, and a spare's card is saved in the top band (`stretch`),
// so its band is never under the band of the word that left. Among the spares, "harder" is "rarer": the place in the
// English frequency list (plan/level.ts). A word that is not in the list (a rare word, a phrase) counts as the rarest.
// Pure: which spare takes the place. -1 = the deck has no spare.
// - The first spare, in the deck's order, that is harder than the word that left.
// - None is harder: the hardest spare left (the first of them when several are as hard).
// - A language with no frequency list: the first spare, in the deck's order.
export function pickSpare(removed: string, spares: { text: string }[], english: boolean): number {
  if (spares.length === 0) return -1;
  if (!english) return 0;
  const hardness = (text: string) => rankOf(text) ?? Infinity;
  const than = hardness(removed);
  const harder = spares.findIndex((s) => hardness(s.text) > than);
  if (harder >= 0) return harder;
  let top = 0;
  for (const [at, s] of spares.entries()) if (hardness(s.text) > hardness(spares[top]!.text)) top = at;
  return top;
}
