import { expect, test } from 'vitest';

// Item 107 follow-up (2026-12-09): every practice type starts one stage earlier, so the stages in this file are one lower than before.
import { backItems, comeBackRound, comingBack, type Check } from '../../src/review/round.js';

// Round 5 (docs/v2/round-5.md D): how the words of the round before come back. Pure.
const check = (cardId: string, type: Check['type']): Check => ({ id: `${cardId}-${type}`, cardId, type, prompt: '', options: ['a', 'b'], answer: 0, optionsIn: 'native' });
const word = (id: string, lastKind: string, stage = 1) => ({ id, stage, lastKind });
const both = (id: string) => [check(id, 'meaning'), check(id, 'gap')];
const show = (items: { kind: string; card: { id: string }; check?: Check; practice?: true }[]) => items.map((i) => (i.kind === 'check' ? `?${i.check!.cardId}:${i.check!.type}` : `${i.practice ? 'p:' : ''}${i.card.id}`));

test('Hard: the card, and a check later; Got it: a check, or the card when no check type is left; Hard words first', () => {
  const words = [word('a', 'got_it'), word('b', 'hard'), word('c', 'got_it'), word('d', 'check_wrong')];
  const checks = new Map([['a', both('a')], ['b', both('b')], ['c', both('c')], ['d', [check('d', 'meaning')]]]);
  const practiced = { c: { meaning: 'right' as const, gap: 'first' as const }, d: { meaning: 'wrong' as const } };
  const { first, extra } = backItems(words, checks, practiced);
  expect(show(first)).toEqual(['p:b', 'p:d', '?a:meaning', 'p:c']);
  expect(extra.map((e) => e.check.id)).toEqual(['b-meaning']); // d has no type left
});

test('a later next round: only the swiped new words and the practice that ended Hard come back', () => {
  const reviewed = [word('n1', 'got_it'), word('p1', 'got_it'), word('p2', 'check_wrong'), word('c1', 'hard'), word('c2', 'got_it')];
  const before = { n: 2, items: [{ cardId: 'n1' }, { cardId: 'p1', checkId: 'p1-gap', type: 'gap' as const }, { cardId: 'p2', checkId: 'p2-gap', type: 'gap' as const }, { cardId: 'c1', again: true as const }, { cardId: 'c2', again: true as const }] };
  const practiced = { p1: { gap: 'right' as const }, p2: { gap: 'wrong' as const }, c1: { card: 'wrong' as const }, c2: { card: 'right' as const } };
  expect(comingBack(reviewed, before, practiced).map((w) => w.id)).toEqual(['n1', 'p2', 'c1']);
  expect(comingBack(reviewed, null, practiced).map((w) => w.id)).toEqual(['n1', 'p1', 'p2', 'c1', 'c2']); // the first next round: all of today
});

test('the round: what comes back, the new words, the fill; a Hard check at least 3 items after its card; at most 15', () => {
  const card = (id: string) => ({ id, stage: 1, lastKind: 'hard' });
  const h = card('h');
  const first = [{ kind: 'card' as const, card: h, practice: true as const }];
  const fill = [{ card: card('f1'), check: check('f1', 'gap') }];
  // Short round: the check goes after the new words, and at least 3 items after the card.
  expect(show(comeBackRound(first, [{ id: 'n1' }], [{ card: h, check: check('h', 'meaning') }], fill))).toEqual(['p:h', 'n1', '?f1:gap', '?h:meaning']);
  expect(show(comeBackRound(first, [{ id: 'n1' }, { id: 'n2' }, { id: 'n3' }, { id: 'n4' }], [{ card: h, check: check('h', 'meaning') }], fill))).toEqual(['p:h', 'n1', 'n2', 'n3', 'n4', '?h:meaning', '?f1:gap']);
  // Too many: the fill goes first, then the Hard checks, then new words. What comes back is always in.
  const many = Array.from({ length: 13 }, (_, i) => ({ kind: 'card' as const, card: card(`w${i}`), practice: true as const }));
  const fresh = [{ id: 'n1' }, { id: 'n2' }, { id: 'n3' }];
  const round = comeBackRound(many, fresh, [{ card: many[0]!.card, check: check('w0', 'gap') }], fill);
  expect(show(round)).toEqual([...many.map((m) => `p:${m.card.id}`), 'n1', 'n2']);
  expect(comeBackRound([...many, ...many.slice(0, 4)], fresh, [], fill)).toHaveLength(17);
});
