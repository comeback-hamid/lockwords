import { gardenEvent, type GardenEvent, type GardenWordState } from '@/garden/event';
import type { Done } from '@/review/rounds';

// b20-practice-minutes (specs/review/mobile, "Planted words card", "Watered words card"): the words of the end cards,
// from the session's log. A word is listed once: its state before its first answer and after its last.
// Planted = a new word swiped and planted (not Too easy). Watered = a word planted before, swiped or answered in a
// quick check; it plays its one event (`gardenEvent`: water, grow or back). `stamp` makes each clip id new for each
// session, so a clip plays once.
export type EndWord = { id: string; word: string; before: GardenWordState; after: GardenWordState; event: GardenEvent | null };

export function sessionWords(log: readonly Done[], stamp: string): { planted: EndWord[]; watered: EndWord[] } {
  const words = new Map<string, Done[]>();
  for (const d of log) words.set(d.cardId, [...(words.get(d.cardId) ?? []), d]);
  const planted: EndWord[] = [];
  const watered: EndWord[] = [];
  for (const [id, done] of words) {
    const first = done[0]!;
    const last = done[done.length - 1]!;
    if (!first.word || done.some((d) => d.easy)) continue;
    const before = first.before ?? { stage: 0 };
    const after = last.after ?? before;
    const key = `${stamp}:${id}`;
    if (first.kind === 'new') {
      // Planted or not is what the new word's own swipe said. A quick check on it later in the session was made before
      // that swipe, so its card still says "not planted" (b20 check: "my word 2" was missing from the first session).
      if ((first.after ?? after).planted === false) continue;
      const to = { ...after, planted: true };
      planted.push({ id, word: first.word, before: { stage: 0, planted: false }, after: to, event: gardenEvent({ stage: 0, planted: false }, to, key) });
    } else if (before.planted !== false) watered.push({ id, word: first.word, before, after, event: gardenEvent(before, after, key) });
  }
  return { planted, watered };
}
