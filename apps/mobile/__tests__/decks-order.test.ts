import { canMove, moved, moveRange, orderIds } from '@/decks/order';

const d = (id: string, started = false, kind: 'plan' | 'own' | 'random' = 'plan') => ({ id, kind, started });

test('single-word decks and started decks do not move', () => {
  expect(canMove(d('a'))).toBe(true);
  expect(canMove(d('a', true))).toBe(false);
  expect(canMove(d('r', false, 'random'))).toBe(false);
  expect(canMove(d('o', false, 'own'))).toBe(true);
});

test('a deck may be dropped anywhere in the run of movable decks around it', () => {
  const decks = [d('r', false, 'random'), d('a', true), d('b'), d('c'), d('d')];
  expect(moveRange(decks, 3)).toEqual([2, 4]);
  expect(moveRange(decks, 2)).toEqual([2, 4]);
});

test('never past a started deck: that deck would change its place', () => {
  const decks = [d('a'), d('b'), d('s', true), d('c'), d('e')];
  expect(moveRange(decks, 0)).toEqual([0, 1]);
  expect(moveRange(decks, 4)).toEqual([3, 4]);
});

test('a fixed deck stays where it is', () => {
  const decks = [d('r', false, 'random'), d('a', true), d('b')];
  expect(moveRange(decks, 0)).toEqual([0, 0]);
  expect(moveRange(decks, 1)).toEqual([1, 1]);
  expect(moveRange(decks, 9)).toEqual([9, 9]);
});

test('moved: one item to a new place, the list itself is not changed', () => {
  const list = ['a', 'b', 'c', 'd'];
  expect(moved(list, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  expect(moved(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
  expect(list).toEqual(['a', 'b', 'c', 'd']);
  expect(moved(list, 7, 0)).toBe(list);
});

test('the order sent to the server names every plan and own deck, and no single-word deck', () => {
  expect(orderIds([d('r', false, 'random'), d('a', true), d('o', false, 'own'), d('b')])).toEqual(['a', 'o', 'b']);
});
