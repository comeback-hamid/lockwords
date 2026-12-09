import { isSpelled, spellSlots, spellTiles } from '@/review/spell';

// V3 batch 3 (Figma PR6): Spell it. One slot per letter (spaces stay as gaps), the word's letters as tiles plus a few
// spare letters, in a mixed order that is the same every time for the same word.
test('one slot per letter; a space is a gap, not a slot', () => {
  expect(spellSlots('salario')).toEqual(['s', 'a', 'l', 'a', 'r', 'i', 'o']);
  expect(spellSlots('la cuenta')).toEqual(['l', 'a', ' ', 'c', 'u', 'e', 'n', 't', 'a']);
  expect(spellSlots('Café')).toEqual(['c', 'a', 'f', 'é']);
});

// Build 12 (item 101): the tiles of a longer word are syllables or small letter groups now
// (__tests__/practice-b12-spell-groups.test.ts). A word of up to 3 letters keeps single letters and 3 spare letters.
test('tiles of a short word: every letter, plus 3 spare letters of the same script, mixed the same way each time', () => {
  const tiles = spellTiles('sal');
  expect(tiles).toHaveLength(6);
  const left = [...tiles];
  for (const l of 'sal') left.splice(left.indexOf(l), 1);
  expect(left).toHaveLength(3);
  expect(left.every((l) => /^\p{Script=Latin}$/u.test(l) && !'sal'.includes(l))).toBe(true);
  expect(spellTiles('sal')).toEqual(tiles);
  expect(tiles.join('')).not.toBe('sal');
  const persian = spellTiles('آب');
  expect(persian).toHaveLength(5);
  expect(persian.every((l) => /^\p{Script=Arabic}$/u.test(l))).toBe(true);
  expect(spellTiles('ab')).toHaveLength(5); // a short word gets spare letters too
});

test('spelled right: the same letters, case aside', () => {
  expect(isSpelled('Salario', ['s', 'a', 'l', 'a', 'r', 'i', 'o'])).toBe(true);
  expect(isSpelled('la cuenta', spellSlots('la cuenta'))).toBe(true);
  expect(isSpelled('salario', ['s', 'a', 'l', 'a', 'r', 'o', 'i'])).toBe(false);
});
