import { expect, test } from 'vitest';

// Item 107 follow-up (2026-12-09): every practice type starts one stage earlier, so the stages in this file are one lower than before.
import { fixtureUseItJudge } from '../../src/llm/fixture.js';
import { ShortVerdictSchema } from '../../src/llm/use-it.js';
import { backItems, crowded, fillOf, mixed, practiceCheck, practiceLadder, type Check, type CheckType, type Item } from '../../src/review/round.js';

// Build 12, item 102 (Hamid, 2026-12-09; docs/product.md 7.0 "Practice"): never two practice items next to each other
// while a word card can go between them, and never the same practice type twice in a row when the word can have
// another type of its level.
type C = { id: string; stage: number; lastKind?: string | null };
const card = (id: string): Item<C> => ({ kind: 'card', card: { id, stage: 2 } });
const check = (id: string, type: CheckType = 'meaning', practice = true): Item<C> => ({ kind: 'check', card: { id, stage: 2 }, check: { id: `${id}-${type}`, cardId: id, type, prompt: id, options: [], answer: 0, optionsIn: 'target' }, ...(practice ? { practice: true as const } : {}) });
const shape = (items: Item<C>[]) => items.map((i) => (i.kind === 'card' ? 'c' : 'K')).join('');
const names = (items: Item<C>[]) => items.map((i) => (i.kind === 'card' ? i.card.id : `${i.check.type}:${i.card.id}`));
const nextTo = (items: Item<C>[]) => items.some((i, at) => at > 0 && i.kind === 'check' && items[at - 1]!.kind === 'check');
const all = (ids: string[]) => new Map(ids.map((id) => [id, (['meaning', 'gap', 'spell', 'sentence'] as const).map((type): Check => ({ id: `${id}-${type}`, cardId: id, type, prompt: id, options: [], answer: 0, optionsIn: 'target' }))]));

test('practice at the end of a round is mixed in between the word cards', () => {
  const round = [...['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(card), check('p'), check('q', 'gap'), check('r')];
  const out = mixed(round);
  expect(nextTo(out)).toBe(false);
  expect(out).toHaveLength(round.length);
  expect(names(out).filter((n) => !n.includes(':'))).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']); // the words keep their order
  expect(out[0]!.kind).toBe('card'); // a round starts with a word while it can
});

test('practice at the start of a next round is mixed in too', () => {
  const out = mixed([check('p'), check('q', 'gap'), check('r'), check('s', 'gap'), ...['a', 'b', 'c', 'd', 'e'].map(card)]);
  expect(nextTo(out)).toBe(false);
  expect(shape(out)).toBe('cKcKcKcKc');
});

test('more practice than words: every word sits between two practice items', () => {
  const out = mixed([check('p'), check('q', 'gap'), check('r'), check('s', 'gap'), card('a'), card('b')]);
  expect(shape(out).includes('cc')).toBe(false);
  expect(shape(out).startsWith('KcKcK')).toBe(true);
  // Nothing but practice: it stays as it is.
  expect(shape(mixed([check('p'), check('q', 'gap')]))).toBe('KK');
});

test('a round that already follows the rule stays as it is', () => {
  const round = [card('a'), card('b'), check('p', 'meaning', false), card('c'), card('d'), check('q', 'gap', false), card('e')];
  expect(mixed(round)).toEqual(round);
});

test('a check never comes before its own word card, and stays 3 items after it', () => {
  // A Hard word: its card, and its check at least 3 items later (round 5).
  const round = [{ ...card('h'), practice: true as const }, check('p'), check('q', 'gap'), card('a'), card('b'), check('h', 'gap'), card('c')];
  const out = mixed(round);
  const at = (name: string) => names(out).indexOf(name);
  expect(at('gap:h') - at('h')).toBeGreaterThan(3);
  expect(nextTo(out)).toBe(false);
});

test('the same type never comes twice in a row while another type waits', () => {
  const out = mixed([card('a'), check('p', 'spell'), card('b'), check('q', 'spell'), card('c'), check('r', 'meaning'), card('d'), check('s', 'meaning')]);
  const types = out.flatMap((i) => (i.kind === 'check' ? [i.check.type] : []));
  expect(types).toEqual(['spell', 'meaning', 'spell', 'meaning']);
  expect(shape(out)).toBe('cKcKcKcK'); // the places stay
  // Only one type: nothing to change.
  const same = [card('a'), check('p', 'spell'), card('b'), check('q', 'spell')];
  expect(mixed(same)).toEqual(same);
});

test('a word takes another type of its level when the practice before it had its type', () => {
  const checks = all(['w']).get('w');
  // A2, stage 1: Spell it first; after a Spell it, pick the meaning.
  expect(practiceCheck({ id: 'w', stage: 1 }, checks, {}, practiceLadder('a2'))!.type).toBe('spell');
  expect(practiceCheck({ id: 'w', stage: 1 }, checks, {}, practiceLadder('a2'), 'spell')!.type).toBe('meaning');
  // Never a type whose stage has not come: A1 at stage 1 has only pick the meaning.
  expect(practiceCheck({ id: 'w', stage: 1 }, checks, {}, practiceLadder('a1'), 'meaning')!.type).toBe('meaning');
  // A type the word had today is not taken again.
  expect(practiceCheck({ id: 'w', stage: 1 }, checks, { meaning: 'right' }, practiceLadder('a2'), 'spell')!.type).toBe('spell');
  // A check that waits for the word stays the one it gets.
  expect(practiceCheck({ id: 'w', stage: 1 }, checks, { spell: 'later' }, practiceLadder('a2'), 'spell')!.type).toBe('spell');
});

test('the practice of a round takes turns between the types', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const fill = fillOf(ids.map((id) => ({ id, stage: 1 })), all(ids), {}, new Set(), 4, practiceLadder('a2'));
  expect(fill.map((f) => f.check.type)).toEqual(['spell', 'meaning', 'spell', 'meaning']);
  const back = backItems(ids.map((id) => ({ id, stage: 1, lastKind: 'got_it' })), all(ids), {}, practiceLadder('a2'));
  expect(back.first.map((i) => (i.kind === 'check' ? i.check.type : 'card'))).toEqual(['spell', 'meaning', 'spell', 'meaning']);
});

test('the type that waits most in the open round is the one to stay away from', () => {
  expect(crowded({})).toBeUndefined();
  expect(crowded({ a: { spell: 'later' } })).toBe('spell');
  expect(crowded({ a: { spell: 'later' }, b: { meaning: 'later' } })).toBeUndefined();
  expect(crowded({ a: { spell: 'later' }, b: { meaning: 'later' }, c: { spell: 'later' }, d: { meaning: 'right' } })).toBe('spell');
});

// Build 12, item 99: Make a sentence is not strict. Fine or a tiny slip: "Great!", no fix. A real grammar problem: one
// short line with the fix in bold.
test('make a sentence, the stand-in judge: a tiny slip is great, a real mistake gets one line', async () => {
  const input = { word: 'negotiation', translation: 'negociación', learningLanguage: 'English', nativeLanguage: 'Spanish' };
  const slip = await fixtureUseItJudge.short!({ ...input, sentence: 'the negotiation was long' });
  expect(slip).toMatchObject({ good: true, fix: null });
  expect(slip.tip ?? null).toBeNull();
  const mistake = await fixtureUseItJudge.short!({ ...input, sentence: 'We was in a negotiation.' });
  expect(mistake.good).toBe(true);
  expect(mistake.tip).toBe('Use **were**, not **was**.');
  expect(mistake.fix).toBe('We were in a negotiation.');
  expect((await fixtureUseItJudge.short!({ ...input, sentence: 'I like tea.' })).good).toBe(false);
  // The model's answer may leave the tip out (an older prompt) or send it.
  expect(ShortVerdictSchema.parse({ good: true, verdict: 'Great! 👍', fix: null }).tip ?? null).toBeNull();
  expect(ShortVerdictSchema.parse({ good: true, verdict: 'Almost!', fix: 'We were late.', tip: 'Use **were**, not **was**.' }).tip).toBe('Use **were**, not **was**.');
});
