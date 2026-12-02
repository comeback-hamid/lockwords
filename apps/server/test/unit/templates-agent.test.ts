import { expect, test } from 'vitest';

import { makeTemplate, polishTemplate, type Chief, type Fix, type Judge, type Work, type Writer } from '../../src/templates/agent.js';
import { checkTemplate } from '../../src/templates/checks.js';
import { goodTemplate } from '../../src/templates/fixture.js';
import { judgeRules, writerRules } from '../../src/templates/prompts.js';
import { JOURNEYS, type Deck } from '../../src/templates/shape.js';

const journey = JOURNEYS[6]!; // en-b1-b2-work
const good = () => goodTemplate(journey).decks;

// A writer that hands out ready decks and remembers what it was asked to fix.
function fakeWriter(decks: Deck[], fixed: (index: number, deck: Deck) => Deck = (_, d) => d) {
  const asked: number[][] = [];
  const writer: Writer = {
    outline: async () => decks.map((d) => ({ title: d.title, situation: d.situation })),
    decks: async (_j, _outline, indexes) => indexes.map((i) => decks[i]!),
    fix: async (_j, template, fixes) => {
      const indexes = [...new Set(fixes.map((f) => f.deck))];
      asked.push(indexes);
      return indexes.map((index) => ({ index, deck: fixed(index, template.decks[index]!) }));
    },
  };
  return { writer, asked };
}
const judge = (name: string, score: number): Judge => ({ name, judge: async () => ({ score, summary: `${name} says fine`, decks: [], issues: [] }) });
const chiefWith = (rounds: Fix[][]): Chief => {
  let n = 0;
  return { decide: async () => ({ fixes: rounds[n++] ?? [], notes: `chief note ${n}` }) };
};

test('it passes in the first round: no fix is asked, judged says 1 round', async () => {
  const { writer, asked } = fakeWriter(good());
  const r = await makeTemplate(journey, { writer, judges: [judge('claude-x', 90), judge('gpt-y', 92)], chief: chiefWith([[]]) });
  expect(asked).toEqual([]);
  expect(r.problems).toEqual([]);
  expect(r.template.id).toBe('en-b1-b2-work');
  expect(r.template.decks).toHaveLength(40);
  expect(r.template.judged).toMatchObject({ by: ['claude-x', 'gpt-y'], score: 91, rounds: 1, passed: true });
  expect(r.template.judged.notes).toContain('chief note 1');
  expect(r.template.judged.notes).toContain('claude-x says fine');
  expect(checkTemplate(r.template)).toEqual([]);
});

test('"should" fixes alone do not stop a pass', async () => {
  const { writer, asked } = fakeWriter(good());
  const r = await makeTemplate(journey, { writer, judges: [judge('a', 90), judge('b', 90)], chief: chiefWith([[{ deck: 2, severity: 'should', what: 'nicer title' }]]) });
  expect(asked).toEqual([]);
  expect(r.template.judged).toMatchObject({ rounds: 1, passed: true });
});

test('a fix, then a pass: only that deck is rewritten', async () => {
  const { writer, asked } = fakeWriter(good(), (_, d) => ({ ...d, situation: 'fixed' }));
  const r = await makeTemplate(journey, { writer, judges: [judge('a', 90), judge('b', 90)], chief: chiefWith([[{ deck: 3, severity: 'must', what: 'too hard' }], []]) });
  expect(asked).toEqual([[3]]);
  expect(r.template.decks[3]!.situation).toBe('fixed');
  expect(r.template.decks[4]!.situation).not.toBe('fixed');
  expect(r.template.judged).toMatchObject({ rounds: 2, passed: true });
});

test('a low score is not a pass, even with no fix list', async () => {
  const { writer } = fakeWriter(good());
  const r = await makeTemplate(journey, { writer, judges: [judge('a', 80), judge('b', 86)], chief: chiefWith([]) });
  expect(r.template.judged).toMatchObject({ score: 83, rounds: 1, passed: false }); // nothing to fix, so judging again would only cost money
});

test('three rounds are not enough: it stops, is judged once more, and says not passed', async () => {
  const must: Fix[] = [{ deck: 0, severity: 'must', what: 'again' }];
  const { writer, asked } = fakeWriter(good());
  let judged = 0;
  const counting: Judge = { name: 'a', judge: async () => (judged++, { score: 90, summary: '', decks: [], issues: [] }) };
  const r = await makeTemplate(journey, { writer, judges: [counting, judge('b', 90)], chief: chiefWith([must, must, must, must]) });
  expect(asked).toHaveLength(4); // 3 rounds, and the "must" fix of the last judging is made too
  expect(judged).toBe(4);
  expect(r.template.judged).toMatchObject({ rounds: 3, passed: false });
  expect(r.template.judged.notes).toContain('After the last judging its 1 "must" fix was made; the result was not judged again.');
});

test('a code problem is a "must" fix: the writer gets the duplicate, and the fixed deck is checked again', async () => {
  const decks = good();
  decks[9]!.items[0]!.text = decks[1]!.items[0]!.text; // a duplicate
  const original = goodTemplate(journey).decks[9]!;
  let seen: Fix[] = [];
  const { writer, asked } = fakeWriter(decks, () => original);
  const fix = writer.fix;
  writer.fix = async (j, t, fixes) => ((seen = fixes), fix(j, t, fixes));
  const r = await makeTemplate(journey, { writer, judges: [judge('a', 95), judge('b', 95)], chief: chiefWith([[], []]) });
  expect(asked).toEqual([[9]]);
  expect(seen[0]).toMatchObject({ deck: 9, severity: 'must' });
  expect(seen[0]!.what).toContain('duplicate');
  expect(r.problems).toEqual([]);
  expect(r.template.judged).toMatchObject({ rounds: 2, passed: true });
});

test('code problems that survive the rounds are repaired, or handed back as problems', async () => {
  const decks = good();
  decks[9]!.items[0]!.text = decks[1]!.items[0]!.text;
  const stubborn = fakeWriter(decks); // never really fixes
  const r = await makeTemplate(journey, { writer: stubborn.writer, judges: [judge('a', 95), judge('b', 95)], chief: chiefWith([]) });
  expect(r.problems.map((p) => p.rule)).toEqual(['duplicate']);
  expect(r.template.judged.passed).toBe(false);
  expect(stubborn.asked).toHaveLength(7); // 3 rounds, the last judging's fix, 3 repair tries
});

test('a writer that hands back a deck nobody asked for is ignored for that deck', async () => {
  const { writer } = fakeWriter(good());
  writer.fix = async (_j, t) => [{ index: 30, deck: { ...t.decks[30]!, situation: 'sneaky' } }, { index: 3, deck: { ...t.decks[3]!, situation: 'fixed' } }];
  const r = await makeTemplate(journey, { writer, judges: [judge('a', 90), judge('b', 90)], chief: chiefWith([[{ deck: 3, severity: 'must', what: 'x' }], []]) });
  expect(r.template.decks[30]!.situation).not.toBe('sneaky');
  expect(r.template.decks[3]!.situation).toBe('fixed');
});

test('the decks are written in batches of 10, each told what is used already', async () => {
  const decks = good();
  const calls: { indexes: number[]; used: number }[] = [];
  const { writer } = fakeWriter(decks);
  writer.decks = async (_j, _o, indexes, used) => (calls.push({ indexes, used: used.length }), indexes.map((i) => decks[i]!));
  await makeTemplate(journey, { writer, judges: [judge('a', 90), judge('b', 90)], chief: chiefWith([[]]) });
  expect(calls.map((c) => c.indexes.length)).toEqual([10, 10, 10, 10]);
  expect(calls[0]!.used).toBe(0);
  expect(calls[1]!.used).toBe(10 * (24 + 5));
});

test('the prompts carry the engine text for the level, the target and the practical rule', () => {
  const b1 = writerRules(journey);
  expect(b1).toContain('Intermediate (B1). No basic words: nothing among the 1,500 most frequent single words');
  expect(b1).toContain('about 12 items right at their level');
  expect(b1).toContain('B2');
  expect(b1).toContain('phrasal verbs, collocations');
  expect(b1).toContain('not rare words');
  expect(b1).toContain('work');

  const a0 = writerRules(JOURNEYS[0]!);
  expect(a0).toContain('Complete beginner, starting from zero.');
  expect(a0).toContain('No idioms');
  expect(a0).toContain('10 to 15 items');

  expect(writerRules(JOURNEYS[8]!)).toContain('IELTS');
  expect(writerRules(JOURNEYS[5]!)).toContain('C2');
  for (const j of JOURNEYS) expect(judgeRules(j)).toContain(writerRules(j));
});

test('with a template made before, nothing is written from zero: it is judged and fixed again', async () => {
  const { writer, asked } = fakeWriter(good(), (_, d) => ({ ...d, situation: 'fixed' }));
  writer.outline = async () => { throw new Error('must not write'); };
  const before = goodTemplate(journey);
  const r = await makeTemplate(journey, { writer, judges: [judge('a', 90), judge('b', 90)], chief: chiefWith([[{ deck: 5, severity: 'must', what: 'x' }], []]) }, before);
  expect(asked).toEqual([[5]]);
  expect(r.template.decks[5]!.situation).toBe('fixed');
  expect(before.decks[5]!.situation).not.toBe('fixed');
  expect(r.history.map((h) => [h.round, h.pass])).toEqual([[1, false], [2, true]]);
});

test('save points: a stopped run goes on where it was, and every batch and fix is saved', async () => {
  const decks = good();
  let stored: Work | null = { outline: decks.map((d) => ({ title: d.title, situation: d.situation })), decks: decks.slice(0, 20) };
  let saves = 0;
  const work = { load: () => stored, save: (w: Work) => ((stored = structuredClone(w)), void saves++) };
  const { writer } = fakeWriter(decks, (_, d) => ({ ...d, situation: 'fixed' }));
  writer.outline = async () => { throw new Error('must not write the outline again'); };
  const batches: number[][] = [];
  const write = writer.decks;
  writer.decks = async (j, o, indexes, used) => (batches.push(indexes), write(j, o, indexes, used));
  const r = await makeTemplate(journey, { writer, work, judges: [judge('a', 90), judge('b', 90)], chief: chiefWith([[{ deck: 1, severity: 'must', what: 'x' }], []]) });
  expect(batches.map((b) => b[0])).toEqual([20, 30]);
  expect(saves).toBe(3); // two batches and one fix
  expect(stored!.decks).toHaveLength(40);
  expect(stored!.decks[1]!.situation).toBe('fixed');
  expect(r.template.judged.passed).toBe(true);
});

test('polish: the "must" fixes that the last judging of a finished file left are made, the "should" ones are not', async () => {
  const before = goodTemplate(journey);
  const { writer, asked } = fakeWriter(before.decks, (_, d) => ({ ...d, situation: 'fixed' }));
  const last = { round: 4, score: 84, pass: false, problems: [], reports: [], notes: '', fixes: [{ deck: 2, severity: 'must' as const, what: 'x' }, { deck: 7, severity: 'should' as const, what: 'y' }] };
  const r = await polishTemplate(journey, before, last, { writer });
  expect(asked).toEqual([[2]]);
  expect(r.problems).toEqual([]);
  expect(r.template.decks[2]!.situation).toBe('fixed');
  expect(before.decks[2]!.situation).not.toBe('fixed');
  expect(r.template.judged).toMatchObject({ score: before.judged.score, passed: before.judged.passed });
  expect(r.template.judged.notes).toContain('its 1 "must" fix was made');
});

test('fewer rounds can be asked for: one round, the last judging, its "must" fixes', async () => {
  const must: Fix[] = [{ deck: 0, severity: 'must', what: 'again' }];
  const { writer, asked } = fakeWriter(good());
  const r = await makeTemplate(journey, { writer, judges: [judge('a', 90), judge('b', 90)], chief: chiefWith([must, must]), rounds: 1 }, goodTemplate(journey));
  expect(asked).toHaveLength(2);
  expect(r.history).toHaveLength(2);
  expect(r.template.judged).toMatchObject({ rounds: 1, passed: false });
});

test('a C1 learner gets a level text of their own, not the engine text written for B2', () => {
  const c1 = writerRules(JOURNEYS[5]!);
  expect(c1).toContain('Advanced (C1). Nothing a B2 learner already knows');
  expect(c1).not.toContain('Upper-intermediate to advanced (B2–C1)');
  expect(writerRules(JOURNEYS[4]!)).toContain('Upper-intermediate to advanced (B2–C1)');
});

test('a fixed deck that is really another deck is not used', async () => {
  const { writer } = fakeWriter(good());
  writer.fix = async (_j, t) => [{ index: 3, deck: structuredClone(t.decks[2]!) }]; // deck 3 handed back under number 4
  const r = await makeTemplate(journey, { writer, judges: [judge('a', 90), judge('b', 90)], chief: chiefWith([[{ deck: 3, severity: 'must', what: 'x' }], []]) });
  expect(r.template.decks[3]!.title).toBe('Deck 4');
  expect(checkTemplate(r.template)).toEqual([]);
});

test('a fixed deck may get a new title when it keeps its words, or new words when it keeps its title', async () => {
  const { writer } = fakeWriter(good());
  writer.fix = async (_j, t) => [
    { index: 3, deck: { ...t.decks[3]!, title: 'A better name' } },
    { index: 4, deck: { ...t.decks[4]!, items: t.decks[4]!.items.map((it, i) => ({ ...it, text: it.kind === 'word' ? `new${i}` : `go new${i}` })) } },
  ];
  const r = await makeTemplate(journey, { writer, judges: [judge('a', 90), judge('b', 90)], chief: chiefWith([[{ deck: 3, severity: 'must', what: 'x' }, { deck: 4, severity: 'must', what: 'y' }], []]) });
  expect(r.template.decks[3]!.title).toBe('A better name');
  expect(r.template.decks[4]!.items[0]!.text).toBe('new0');
});

test('judge only: one judging, no word is changed, the score is the new one', async () => {
  const before = goodTemplate(journey);
  const { writer, asked } = fakeWriter(before.decks);
  const r = await makeTemplate(journey, { writer, judges: [judge('a', 80), judge('b', 84)], chief: chiefWith([[{ deck: 0, severity: 'must', what: 'x' }]]), judgeOnly: true }, before);
  expect(asked).toEqual([]);
  expect(r.template.decks).toEqual(before.decks);
  expect(r.template.judged).toMatchObject({ score: 82, rounds: 1, passed: false });
});
