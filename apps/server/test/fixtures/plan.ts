import type { Template } from '../../src/plan/template.js';

// A small template for tests, until stream A's real files are used: `decks` decks of `size` made-up words each, 5 spares per deck.
export function makeTemplate(id: string, decks: number, size: number): Template {
  const [, from = 'b1', to = 'b2', focus = 'general'] = id.split('-');
  return {
    id, learning: 'English', from, to, focus,
    decks: Array.from({ length: decks }, (_, d) => ({
      title: `Deck ${d + 1}`,
      situation: `When you need the words of deck ${d + 1}.`,
      items: Array.from({ length: size }, (_, i) => ({ text: `word ${d + 1}-${i + 1}`, kind: 'word' as const, band: (['easy', 'at_level', 'at_level', 'stretch'] as const)[i % 4]! })),
      spares: Array.from({ length: 5 }, (_, i) => ({ text: `spare ${d + 1}-${i + 1}`, kind: 'word' as const })),
    })),
  };
}
