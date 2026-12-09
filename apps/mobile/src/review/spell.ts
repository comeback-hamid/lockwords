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

// Rows of boxes (walkthrough 2026-12-08: the slots wrapped as 2 + 4 + 1, one box alone on a line). The app lays the
// boxes out itself instead of letting them wrap. Never one box alone on a line (unless the word has one letter).

// `n` items in as few rows of at most `perRow` as can be, as even as can be (the first rows get the extra one).
export function evenRows(n: number, perRow: number): number[][] {
  if (n <= 0) return [];
  const count = Math.ceil(n / Math.max(1, perRow));
  const rows: number[][] = [];
  let at = 0;
  for (let r = 0; r < count; r++) {
    const size = Math.floor(n / count) + (r < n % count ? 1 : 0);
    rows.push(Array.from({ length: size }, (_, i) => at + i));
    at += size;
  }
  return rows;
}

export type BoxSizes = { box: number; least: number; gap: number; wordGap: number };

// The slots (from `spellSlots`) in rows that fit `width`. One line when the word fits, with smaller boxes if needed
// (never under `least`). Else full-size boxes in rows: whole words per line when that leaves no box alone, else the
// letters split evenly. A gap never starts or ends a line.
export function spellRows(slots: string[], width: number, s: BoxSizes): { box: number; rows: number[][] } {
  const all = slots.map((_, i) => i);
  const letters = all.filter((i) => slots[i] !== GAP);
  const gaps = slots.length - letters.length;
  const widthOf = (row: number[], box: number) => row.reduce((w, i) => w + (slots[i] === GAP ? s.wordGap : box), 0) + s.gap * Math.max(0, row.length - 1);
  const fits = (row: number[], box: number) => widthOf(row, box) <= width;
  const lonely = (rows: number[][]) => letters.length > 1 && rows.some((r) => r.filter((i) => slots[i] !== GAP).length < 2);
  // One line: the biggest box that fits.
  const oneLine = Math.floor((width - gaps * s.wordGap - s.gap * Math.max(0, slots.length - 1)) / Math.max(1, letters.length));
  if (oneLine >= s.least) return { box: Math.min(s.box, oneLine), rows: [all] };
  const box = s.box;
  // Whole words per line.
  const words: number[][] = [];
  for (const i of all) {
    if (slots[i] === GAP) words.push([]);
    else if (words.length === 0) words.push([i]);
    else words[words.length - 1]!.push(i);
  }
  const whole = words.filter((w) => w.length > 0);
  if (whole.every((w) => fits(w, box))) {
    const rows: number[][] = [];
    for (const w of whole) {
      const last = rows[rows.length - 1];
      const joined = last ? [...last, gapBetween(slots, last, w), ...w] : null;
      if (last && joined && fits(joined, box)) rows[rows.length - 1] = joined;
      else rows.push([...w]);
    }
    if (!lonely(rows)) return { box, rows };
  }
  // The letters split evenly, more rows until every row fits. A gap inside a row stays; at a row's edge it goes.
  for (let count = 2; count <= letters.length; count++) {
    const rows = evenRows(letters.length, Math.ceil(letters.length / count)).map((r) => {
      const from = letters[r[0]!]!;
      const to = letters[r[r.length - 1]!]!;
      return all.slice(from, to + 1);
    });
    if (rows.every((r) => fits(r, box)) && !lonely(rows)) return { box, rows };
  }
  return { box: s.least, rows: letters.map((i) => [i]) }; // a box wider than the screen: cannot happen with real sizes
}

// The gap slot that sits between two whole words (the index of the first space after the row's last letter).
function gapBetween(slots: string[], row: number[], next: number[]): number {
  for (let i = row[row.length - 1]! + 1; i < next[0]!; i++) if (slots[i] === GAP) return i;
  return row[row.length - 1]! + 1;
}
