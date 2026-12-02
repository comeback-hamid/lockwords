// A made-up template that passes every code check. For tests and for a dry run of the script (no AI, no key).
import { DECKS, itemsPerDeck, SPARES, templateId, type Deck, type Item, type Journey, type Kind, type Template } from './shape.js';

export function goodTemplate(j: Journey): Template {
  const size = itemsPerDeck(j.from).aim;
  const level = Math.round(size / 2);
  const stretch = Math.floor((size - level) / 2);
  const easy = size - level - stretch;
  const kinds: Kind[] = j.from === 'a0' ? ['word', 'word', 'word', 'word', 'word', 'phrase'] : ['word', 'collocation', 'phrase', 'phrasal_verb'];
  const name = (d: number, i: number, kind: Kind) => (kind === 'word' ? `w${d}x${i}` : `go w${d}x${i}`);
  const decks: Deck[] = Array.from({ length: DECKS.aim }, (_, d) => ({
    title: `Deck ${d + 1}`,
    situation: `When you need the words of deck ${d + 1}.`,
    items: Array.from({ length: size }, (_, i): Item => {
      const kind = kinds[i % kinds.length]!;
      return { text: name(d, i, kind), kind, band: i < easy ? 'easy' : i < easy + level ? 'at_level' : 'stretch' };
    }),
    spares: Array.from({ length: SPARES }, (_, i) => ({ text: name(d, size + i, kinds[i % kinds.length]!), kind: kinds[i % kinds.length]! })),
  }));
  return { id: templateId(j), learning: j.learning, from: j.from, to: j.to, focus: j.focus, decks, judged: { by: ['fixture-a', 'fixture-b'], score: 100, rounds: 1, passed: true, notes: 'A made-up template for tests.' } };
}
