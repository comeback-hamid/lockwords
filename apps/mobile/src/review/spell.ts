// V3 batch 3 (Figma PR6, docs/product.md 7.0 "Spell it"): the word is heard, never shown. One empty slot per letter,
// letter tiles below with a few spare letters. The server checks the answer too (POST /v1/checks/{id}/answer, `text`).
export const SPARE = 3;
const GAP = ' ';
const lower = (word: string) => word.normalize('NFC').toLocaleLowerCase();

// The slots, in order: one per letter. A space stays a space (a gap between two words, never a slot to fill).
export const spellSlots = (word: string): string[] => [...lower(word).trim().replace(/\s+/gu, GAP)];
// The letters to place: every slot that is not a gap.
export const lettersOf = (word: string): string[] => spellSlots(word).filter((l) => l !== GAP);

// A small fixed random from the word, so the tiles are the same each time the card is drawn (a restart, a swipe back).
function random(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

// Spare letters: letters near the word's own letters in the same script, never one of the word's letters. Works for
// every alphabet without a list per language.
function spares(letters: string[], next: () => number): string[] {
  const own = new Set(letters);
  const found: string[] = [];
  const isLetter = (c: string) => /^\p{L}$/u.test(c);
  const script = (c: string) => [/\p{Script=Latin}/u, /\p{Script=Arabic}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u, /\p{Script=Hebrew}/u, /\p{Script=Devanagari}/u, /\p{Script=Hangul}/u, /\p{Script=Han}/u, /\p{Script=Hiragana}/u, /\p{Script=Katakana}/u, /\p{Script=Thai}/u].findIndex((r) => r.test(c));
  for (let tries = 0; found.length < SPARE && tries < 200; tries++) {
    const from = letters[Math.floor(next() * letters.length)] ?? 'a';
    const step = 1 + Math.floor(next() * 6);
    const code = from.codePointAt(0)! + (next() < 0.5 ? -step : step);
    const c = lower(String.fromCodePoint(Math.max(0x41, code)));
    if (isLetter(c) && c.length === 1 && script(c) === script(from) && !own.has(c) && !found.includes(c)) found.push(c);
  }
  return found;
}

// The tiles: the word's letters and the spare letters, mixed (never in the word's own order).
export function spellTiles(word: string): string[] {
  const letters = lettersOf(word);
  const next = random(lower(word));
  const tiles = [...letters, ...spares(letters, next)];
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
  }
  if (tiles.slice(0, letters.length).join('') === letters.join('') && tiles.length > 1) tiles.push(tiles.shift()!);
  return tiles;
}

// Right when the placed letters (gaps included, as `spellSlots` gives them) make the word.
export const isSpelled = (word: string, placed: string[]): boolean => placed.join('') === spellSlots(word).join('');
