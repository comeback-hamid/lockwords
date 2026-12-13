import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

import { expect, test } from 'vitest';

import { checkSkeleton } from '../../src/plan/check.js';
import { fallbackSentence, optionsIn } from '../../src/plan/learner.js';
import { checkOrder, deckInUse, goalWords, listed, placeAfterInUse, randomTitles, toPrepare, type PlanRow } from '../../src/plan/order.js';
import { PICTURE_TRIES, picturesWait } from '../../src/plan/pictures.js';
import { journey, levelCode, readTemplates, templateIds, type SkeletonDeck } from '../../src/plan/template.js';
import { makeTemplate } from '../fixtures/plan.js';

// V2 plan: the rules that need no database and no model.

test('the level: brand new is A0, a higher test wins, a far lower test moves the pick one level (2026-12-13), C2 takes the top journey', () => {
  expect(levelCode({ level: 'brand_new', cefr: null })).toBe('a0');
  expect(levelCode({ level: 'beginner', cefr: 'B1' })).toBe('b1');
  expect(levelCode({ level: 'intermediate', cefr: null })).toBe('b1');
  expect(journey('b1')).toEqual({ from: 'b1', to: 'b2' });
  expect(journey('c2')).toEqual({ from: 'c1', to: 'c2' });
});

test('which template: the goal’s own for the level, then the everyday one; only for English', () => {
  const p = { level: 'intermediate' as const, cefr: 'B1', learningLanguage: 'en' };
  expect(templateIds({ ...p, goal: 'work' })).toEqual(['en-b1-b2-work', 'en-b1-b2']);
  expect(templateIds({ ...p, goal: 'exam', exam: 'ielts' })).toEqual(['en-b1-b2-ielts', 'en-b1-b2']);
  expect(templateIds({ ...p, goal: 'exam', exam: 'gre' })).toEqual(['en-b1-b2']);
  expect(templateIds({ ...p, goal: 'travel' })).toEqual(['en-b1-b2']);
  expect(templateIds({ ...p, learningLanguage: 'English', level: 'brand_new', cefr: null, goal: 'travel' })).toEqual(['en-a0-a1']);
  expect(templateIds({ ...p, learningLanguage: 'es', goal: 'work' })).toEqual([]);
});

test('templates are read from files; a missing or broken file is skipped', () => {
  const dir = mkdtempSync(`${tmpdir()}/lw-templates-`);
  writeFileSync(`${dir}/en-b1-b2.json`, JSON.stringify(makeTemplate('en-b1-b2', 3, 20)));
  writeFileSync(`${dir}/en-b1-b2-work.json`, '{"id": "broken"}');
  const read = readTemplates(dir);
  expect(read(['en-b1-b2-work', 'en-b1-b2'])?.id).toBe('en-b1-b2');
  expect(read(['en-a0-a1'])).toBeNull();
});

const deck = (title: string, words: string[], spares: string[] = ['s1', 's2', 's3', 's4', 's5'].map((s) => `${title} ${s}`)): SkeletonDeck => ({
  title,
  items: words.map((text) => ({ text, kind: 'word', band: 'at_level' })),
  spares: spares.map((text) => ({ text, kind: 'word' })),
});
const words = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix} ${i + 1}`);

test('the check: a word is kept once in the whole plan, in the first deck that has it', () => {
  const out = checkSkeleton([deck('One', [...words('a', 20), 'Follow up']), deck('Two', ['follow up ', ...words('b', 20)], ['a 1', ...words('spare', 6)])], 'b1');
  expect(out[0]!.items).toHaveLength(21);
  expect(out[1]!.items.map((i) => i.text)).toEqual(words('b', 20));
  expect(out[1]!.spares!.map((s) => s.text)).toEqual(words('spare', 5)); // "a 1" is a word of deck One; 5 spares at most
});

test('the check: A0 gets no idioms, a deck is cut at 30 words, a deck that lost most of its words is dropped', () => {
  const idiom = { text: 'piece of cake', kind: 'idiom' as const, band: 'stretch' as const };
  const a0 = checkSkeleton([{ ...deck('Hello', words('a', 10)), items: [...deck('Hello', words('a', 10)).items, idiom] }], 'a0');
  expect(a0[0]!.items.map((i) => i.text)).not.toContain('piece of cake');
  expect(checkSkeleton([{ ...deck('Hello', words('a', 20)), items: [...deck('Hello', words('a', 20)).items, idiom] }], 'b1')[0]!.items).toHaveLength(21);
  expect(checkSkeleton([deck('Long', words('a', 40))], 'b1')[0]!.items).toHaveLength(30);
  expect(checkSkeleton([deck('One', words('a', 20)), deck('Same again', words('a', 20)), deck('Three', words('c', 20))], 'b1').map((d) => d.title)).toEqual(['One', 'Three']);
  expect(() => checkSkeleton([deck('Tiny', words('a', 3))], 'b1')).toThrow('no deck');
});

test('the check: a first deck made for the learner must be whole (size for the level, 5 spares)', () => {
  const rest = deck('Rest', words('r', 20));
  expect(() => checkSkeleton([deck('Mine', words('m', 12)), rest], 'b1', { strictFirst: true })).toThrow('12 words');
  expect(() => checkSkeleton([deck('Mine', words('m', 20), ['x']), rest], 'b1', { strictFirst: true })).toThrow('spare');
  expect(checkSkeleton([deck('Mine', words('m', 12)), rest], 'a1', { strictFirst: true })).toHaveLength(2); // 10 to 15 for A0 and A1
});

let n = 0;
const row = (over: Partial<PlanRow> & { cards?: PlanRow['cards'] }): PlanRow => ({
  id: over.id ?? `d${++n}`, title: 'T', titleTranslation: null, kind: 'plan', state: 'skeleton', position: null, createdAt: new Date('2026-12-02T10:00:00Z'), pictureId: null,
  cards: Array.from({ length: 3 }, () => ({ stage: 0, known: false, reviewed: false })),
  ...over,
});
const done = [{ stage: 2, known: false, reviewed: true }, { stage: 0, known: true, reviewed: true }];
const half = [{ stage: 1, known: false, reviewed: true }, { stage: 0, known: false, reviewed: false }];

test('the deck in use is the first with a new word left; it and the next two are prepared, no more', () => {
  const rows = [row({ id: 'a', position: 0, state: 'ready', cards: done }), row({ id: 'b', position: 1, state: 'ready', cards: half }), row({ id: 'c', position: 2 }), row({ id: 'd', position: 3 }), row({ id: 'e', position: 4 })];
  expect(deckInUse(rows)!.id).toBe('b');
  expect(toPrepare(rows).map((d) => d.id)).toEqual(['c', 'd']);
  // One of the next two is already being prepared, or is the learner's own deck: nothing to start for it.
  expect(toPrepare([rows[1]!, { ...rows[2]!, state: 'preparing' }, { ...rows[3]!, kind: 'own', state: 'ready' }, rows[4]!]).map((d) => d.id)).toEqual([]);
  expect(toPrepare([row({ id: 'x', position: 0 })]).map((d) => d.id)).toEqual(['x']);
});

test('the list: single-word decks first, named by month; an own deck goes right after the deck in use', () => {
  const rows = [
    row({ id: 'p1', position: 0, state: 'ready', cards: half }),
    row({ id: 'p2', position: 1 }),
    row({ id: 'r2', kind: 'random', state: 'ready', createdAt: new Date('2026-12-20T10:00:00Z') }),
    row({ id: 'r1', kind: 'random', state: 'ready', createdAt: new Date('2026-12-03T10:00:00Z') }),
    row({ id: 'r0', kind: 'random', state: 'ready', createdAt: new Date('2026-11-30T10:00:00Z') }),
    row({ id: 'own', kind: 'own', state: 'ready' }),
  ];
  expect(listed(rows).map((d) => d.id)).toEqual(['r0', 'r1', 'r2', 'p1', 'p2', 'own']);
  expect([...randomTitles(rows).values()]).toEqual(['Random words · November', 'Random words · December', 'Random words · December 2']);
  expect(placeAfterInUse(rows, ['own'])).toEqual(['p1', 'own', 'p2']);
  expect(placeAfterInUse([row({ id: 'p1', position: 0, state: 'ready', cards: done })], ['own'])).toEqual(['own', 'p1']); // no deck in use: first
});

test('a new order: every deck once, and a started deck keeps its place', () => {
  const rows = [row({ id: 'a', position: 0, state: 'ready', cards: half }), row({ id: 'b', position: 1 }), row({ id: 'c', position: 2 }), row({ id: 'r', kind: 'random' })];
  expect(checkOrder(rows, ['a', 'c', 'b'])).toBe('ok');
  expect(checkOrder(rows, ['c', 'a', 'b'])).toBe('deck_started');
  expect(checkOrder(rows, ['a', 'c'])).toBe('bad_order');
  expect(checkOrder(rows, ['a', 'c', 'c'])).toBe('bad_order');
  expect(checkOrder(rows, ['a', 'c', 'r'])).toBe('bad_order');
});

test('the sentence without the model, and the language of quick-check options', () => {
  expect(fallbackSentence({ goal: 'exam', exam: 'ielts', targetDate: '2027-01-20' }, 'b2')).toBe('Ready for your IELTS on 20 January.');
  expect(fallbackSentence({ goal: 'work', exam: null, targetDate: '2027-01-20' }, 'b2')).toBe('Ready by 20 January.');
  expect(fallbackSentence({ goal: 'travel', exam: null, targetDate: 'soon' }, 'a2')).toBe('You can reach A2.');
  expect([optionsIn('a0'), optionsIn('b1'), optionsIn('b2'), optionsIn('c1')]).toEqual(['native', 'native', 'target', 'target']);
});

// Walkthrough 2026-12-08, #4: the band said "500 words" while the garden under it counted 495 (rounded to 50). The
// garden counts every word of the plan, so the band says the same exact number: the two always add up.
test('the goal of the band: the exact words of the plan (the garden adds up to it), never under what is learned', () => {
  expect(goalWords(547, 10)).toBe(547); // en-a0-a1: "Your next 547 words", as the garden counts them
  expect(goalWords(495, 0)).toBe(495); // was 500 (Tom's plan in the walkthrough)
  expect(goalWords(949, 0)).toBe(949); // was 950 (Sara's plan)
  expect(goalWords(1012, 0)).toBe(1012);
  expect(goalWords(574, 500)).toBe(574);
  expect(goalWords(574, 580)).toBe(580); // never under what is learned: the bar is full, never "580 of 574"
  expect(goalWords(20, 0)).toBe(20);
  expect(goalWords(0, 0)).toBe(1000); // the plan is still being made
});

// docs/product.md 7.7 "Limits": a deck whose pictures failed is drawn again, a few times, never in a loop.
test('pictures that failed: tried again after 1, 5 and 30 minutes by itself, then once an hour only when the learner opens the deck, 8 runs at most', () => {
  const min = 60_000;
  expect([1, 2, 3].map((runs) => picturesWait(runs, 'auto'))).toEqual([1 * min, 5 * min, 30 * min]);
  expect(picturesWait(4, 'auto')).toBeNull(); // by itself: over
  expect([1, 2, 3].map((runs) => picturesWait(runs, 'open'))).toEqual([1 * min, 5 * min, 30 * min]);
  expect([4, 5, 6, 7].map((runs) => picturesWait(runs, 'open'))).toEqual(Array(4).fill(60 * min));
  expect(picturesWait(PICTURE_TRIES, 'open')).toBeNull();
  expect(PICTURE_TRIES).toBe(8);
  expect(picturesWait(0, 'auto')).toBe(0); // a deck from before this rule: never counted, so due now
});
