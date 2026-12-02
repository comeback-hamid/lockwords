// A template as one table for people: deck, item, kind, band. The spares come last in each deck with the band "spare".
import type { Template } from './shape.js';

const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function templateCsv(t: Template): string {
  const rows = [['deck', 'item', 'kind', 'band']];
  t.decks.forEach((deck, d) => {
    const name = `${d + 1}. ${deck.title}`;
    for (const it of deck.items) rows.push([name, it.text, it.kind, it.band]);
    for (const sp of deck.spares) rows.push([name, sp.text, sp.kind, 'spare']);
  });
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n';
}
