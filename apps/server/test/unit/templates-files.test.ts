import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

import { checkTemplate } from '../../src/templates/checks.js';
import { readTemplates } from '../../src/plan/template.js';
import { JOURNEYS, templateId, type Template } from '../../src/templates/shape.js';

// The files stream B1 reads. No AI here: they were made once by scripts/templates-make.ts and are checked as they are.
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'templates');
const read = (id: string) => JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')) as Template;

test('the nine English templates of the contract are there, and nothing else', () => {
  expect(readdirSync(dir).filter((f) => f.endsWith('.json')).sort()).toEqual(JOURNEYS.map((j) => `${templateId(j)}.json`).sort());
});

for (const j of JOURNEYS) {
  const id = templateId(j);
  test.runIf(existsSync(join(dir, `${id}.json`)))(`${id} passes every code check and was judged by two models`, () => {
    const t = read(id);
    expect(checkTemplate(t)).toEqual([]);
    expect(t).toMatchObject({ id, learning: j.learning, from: j.from, to: j.to, focus: j.focus });
    expect(new Set(t.judged.by).size).toBe(2);
    expect(t.judged.rounds).toBeLessThanOrEqual(3);
    expect(t.judged.notes.length).toBeGreaterThan(20);
    const items = t.decks.reduce((n, d) => n + d.items.length, 0);
    if (j.from === 'a0') expect(items).toBeGreaterThanOrEqual(400);
    else expect(items).toBeGreaterThanOrEqual(800);
    expect(items).toBeLessThanOrEqual(1300);
    // The plan code (stream B1) reads the same file with its own, looser shape: nothing may be lost on the way.
    const forPlan = readTemplates()([id]);
    expect(forPlan?.decks.map((d) => [d.title, d.items.map((i) => [i.text, i.kind, i.band]), d.spares?.map((s) => [s.text, s.kind])])).toEqual(t.decks.map((d) => [d.title, d.items.map((i) => [i.text, i.kind, i.band]), d.spares.map((s) => [s.text, s.kind])]));
  });
}
