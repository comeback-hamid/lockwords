import { expect, test } from 'vitest';

import { checkSkeleton } from '../../src/plan/check.js';
import type { SkeletonDeck } from '../../src/plan/template.js';

// Live plans (Hamid, 2026-12-08, after docs/v2/template-vs-live-2026-12-08.md): the judges found the same item twice in
// a plan, written a bit differently ("to cast doubt on" / "cast doubt on", "a red herring" / "red herring",
// "As I was saying, ..." / "as I was saying"). An item is learned once, however it is written.
const words = (p: string, n: number) => Array.from({ length: n }, (_, i) => `${p} ${i + 1}`);
const deck = (title: string, items: string[], spares: string[] = []): SkeletonDeck => ({
  title, titleTranslation: null, situation: null,
  items: items.map((text) => ({ text, kind: 'phrase' as const, band: 'at_level' as const })),
  spares: spares.map((text) => ({ text, kind: 'phrase' as const })),
});

test('the same item written a little differently is a repeat: "to", an article, a question mark or "…" do not count', () => {
  const out = checkSkeleton(
    [
      deck('One', [...words('a', 20), 'to cast doubt on', 'a red herring', 'As I was saying, …', 'How much is it?']),
      deck('Two', [...words('b', 20), 'cast doubt on', 'red herring', 'as I was saying', 'how much is it', 'el arroz']),
      deck('Three', [...words('c', 20), 'arroz', 'la compra', 'Compra']),
    ],
    'b1',
  );
  expect(out[1]!.items.map((i) => i.text)).toEqual([...words('b', 20), 'el arroz']);
  expect(out[2]!.items.map((i) => i.text)).toEqual([...words('c', 20), 'la compra']);
});

test('a deck that lost words to repeats gets them back from its spares, up to the smallest deck size', () => {
  const out = checkSkeleton([deck('One', words('word', 20)), deck('Two', [...words('b', 18), 'Word 1', 'the word 2'], ['spare 1', 'word 3', 'spare 2', 'spare 3'])], 'b1');
  expect(out[1]!.items.map((i) => i.text)).toEqual([...words('b', 18), 'spare 1', 'spare 2']); // 20 = the smallest size from B1
  expect(out[1]!.spares!.map((s) => s.text)).toEqual(['spare 3']);
});
