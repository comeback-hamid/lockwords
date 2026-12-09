import { isSpelled, spellGroups, spellSlots, spellTiles } from '@/review/spell';

// Build 12, item 101 (Hamid, 2026-12-09; docs/product.md 7.0 "Spell it"): the tiles are syllables, or small letter
// groups, not single letters (happiness → hap · pi · ness).
const GAP = ' ';
const letters = (group: string) => group.match(/\P{M}\p{M}*/gu) ?? [];

test('Latin scripts: groups on the borders of vowels and consonants', () => {
  expect(spellGroups('happiness')).toEqual(['hap', 'pi', 'ness']);
  expect(spellGroups('Salario')).toEqual(['sa', 'la', 'rio']);
  expect(spellGroups('negotiation')).toEqual(['ne', 'go', 'tia', 'tion']);
  expect(spellGroups('teacher')).toEqual(['tea', 'cher']); // ch is one sound: it is not split
  expect(spellGroups('monster')).toEqual(['mon', 'ster']);
  expect(spellGroups('beyond')).toEqual(['be', 'yond']); // y before a vowel is a consonant
  expect(spellGroups('quiero')).toEqual(['quie', 'ro']);
  expect(spellGroups('señora')).toEqual(['se', 'ño', 'ra']);
});

test('every group has 2 to 4 letters when the word allows it, and the groups make the word', () => {
  const words = ['happiness', 'strength', 'beautiful', 'idea', 'area', 'amazing', 'tarjeta', 'rhythm', 'schwarz', 'entrepreneurship', 'cuenta', 'été', 'mañana', 'Straße', 'tree'];
  for (const word of words) {
    const groups = spellGroups(word);
    expect(groups.join('')).toBe(word.normalize('NFC').toLocaleLowerCase());
    expect(groups.length).toBeGreaterThan(1);
    for (const g of groups) expect(letters(g).length).toBeLessThanOrEqual(4);
  }
  expect(spellGroups('strength')).toEqual(['stre', 'ngth']); // one syllable: two halves
  expect(spellGroups('idea')).toEqual(['id', 'ea']); // a lone letter joins the group next to it
  expect(spellGroups('amazing')).toEqual(['ama', 'zing']);
});

test('a word of up to 3 letters keeps single letters; a space stays a gap', () => {
  expect(spellGroups('sal')).toEqual(['s', 'a', 'l']);
  expect(spellGroups('ab')).toEqual(['a', 'b']);
  expect(spellGroups('la cuenta')).toEqual(['l', 'a', GAP, 'cuen', 'ta']);
  expect(spellGroups('  ice   cream ')).toEqual(['i', 'c', 'e', GAP, 'cream'.slice(0, 3), 'cream'.slice(3)]);
});

test('other scripts: small groups of two letters; one sign per tile where a sign is a syllable', () => {
  expect(spellGroups('کتاب')).toEqual(['کت', 'اب']);
  expect(spellGroups('привет')).toEqual(['пр', 'ив', 'ет']);
  expect(spellGroups('مدرسة')).toEqual(['مد', 'رسة']); // never a group of one letter at the end
  expect(spellGroups('ありがとう')).toEqual(['あ', 'り', 'が', 'と', 'う']);
  expect(spellGroups('고맙습니다')).toEqual(['고', '맙', '습', '니', '다']);
  // A mark stays with its letter.
  expect(spellGroups('नमस्ते').join('')).toBe('नमस्ते');
  expect(spellGroups('नमस्ते').every((g) => !/^\p{M}/u.test(g))).toBe(true);
});

test('the tiles: the groups of the word and 2 spare groups that look alike, mixed the same way each time', () => {
  const tiles = spellTiles('happiness');
  expect(tiles).toHaveLength(5);
  const left = [...tiles];
  for (const g of ['hap', 'pi', 'ness']) left.splice(left.indexOf(g), 1);
  expect(left).toHaveLength(2);
  // A spare group is one of the word's groups with one letter changed: the same length, never one of the groups.
  for (const spare of left) {
    expect(['hap', 'pi', 'ness']).not.toContain(spare);
    expect([3, 2, 4]).toContain(spare.length);
    expect(/^\p{Script=Latin}+$/u.test(spare)).toBe(true);
  }
  expect(spellTiles('happiness')).toEqual(tiles);
  expect(tiles.slice(0, 3)).not.toEqual(['hap', 'pi', 'ness']);
  const persian = spellTiles('کتاب');
  expect(persian).toHaveLength(4);
  expect(persian.every((g) => /^\p{Script=Arabic}+$/u.test(g))).toBe(true);
  // A short word keeps letters and gets 3 spare letters, as before.
  expect(spellTiles('sal')).toHaveLength(6);
  expect(spellTiles('sal').every((t) => t.length === 1)).toBe(true);
});

test('spelled right: the placed groups make the word, whatever the tiles were', () => {
  expect(isSpelled('Happiness', ['hap', 'pi', 'ness'])).toBe(true);
  expect(isSpelled('happiness', ['pi', 'hap', 'ness'])).toBe(false);
  expect(isSpelled('la cuenta', spellGroups('la cuenta'))).toBe(true);
  expect(spellGroups('la cuenta').join('')).toBe(spellSlots('la cuenta').join(''));
});
