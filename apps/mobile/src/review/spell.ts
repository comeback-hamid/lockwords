// V3 batch 3 (Figma PR6, docs/product.md 7.0 "Spell it"): the word is heard, never shown. The server checks the answer
// too (POST /v1/checks/{id}/answer, `text`).
// Build 12 (Hamid, 2026-12-09, item 101): the tiles are syllables, or small letter groups, not single letters
// (happiness → hap · pi · ness). One slot per group, and a few spare groups among the tiles.
export const SPARE = 3; // spare letters, when the tiles are single letters
export const SPARE_GROUPS = 2; // spare groups, when the tiles are groups
const GAP = ' ';
const lower = (word: string) => word.normalize('NFC').toLocaleLowerCase();

// The word's letters, in order. A space stays a space (a gap between two words, never a slot to fill).
export const spellSlots = (word: string): string[] => [...lower(word).trim().replace(/\s+/gu, GAP)];
// The letters to place: every slot that is not a gap.
export const lettersOf = (word: string): string[] => spellSlots(word).filter((l) => l !== GAP);

// ---- The groups (build 12) ----
const SHORT = 3; // a word of up to 3 letters keeps single letters (one tile would give the word away)
const MOST = 4; // a group has at most 4 letters
// One sign is one syllable (or one word) in these scripts: every sign is its own tile.
const SIGN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const LATIN = /\p{Script=Latin}/u;
// A letter with the marks that belong to it (an accent written as its own sign, Arabic and Hebrew vowel marks, a
// Devanagari vowel sign): they never part.
const signs = (word: string): string[] => word.match(/\P{M}\p{M}*/gu) ?? [];
const bare = (letter: string) => letter.normalize('NFD')[0] ?? '';
const VOWELS = 'aeiouyæøœ';
// Two consonants that are one sound stay together (teach·er, not teac·her).
const PAIRS = ['ch', 'sh', 'th', 'ph', 'wh', 'gh', 'ck', 'qu', 'gn', 'll', 'rr'];

// Latin scripts: syllables on the borders of vowels and consonants. One consonant between two vowels starts the next
// syllable (sa·la·rio); two are split (hap·pi·ness) unless they are one sound; of three or more the first stays.
// It is a simple rule, not a dictionary: the groups are small and easy to read, which is all a tile needs.
function syllables(letters: string[]): string[] {
  const vowel = letters.map((l, i) => {
    const c = bare(l);
    if (!VOWELS.includes(c)) return false;
    const next = letters[i + 1] ? bare(letters[i + 1]!) : '';
    if (c === 'y') return !(next && VOWELS.includes(next) && next !== 'y'); // yes, be·yond: a consonant before a vowel
    if (c === 'u' && i > 0 && bare(letters[i - 1]!) === 'q') return false; // qu is one sound
    return true;
  });
  const cuts: number[] = [];
  let i = 0;
  while (i < letters.length && !vowel[i]) i++; // the consonants before the first vowel
  while (i < letters.length) {
    while (i < letters.length && vowel[i]) i++; // the vowels of this syllable
    const from = i;
    while (i < letters.length && !vowel[i]) i++;
    if (i >= letters.length) break; // the last consonants stay with the last syllable
    const between = i - from;
    const pair = letters.slice(i - 2, i).map(bare).join('');
    if (between === 1) cuts.push(from);
    else if (between === 2) cuts.push(PAIRS.includes(pair) ? from : from + 1);
    else if (between > 2) cuts.push(from + 1);
  }
  return [0, ...cuts].map((at, n) => letters.slice(at, cuts[n] ?? letters.length).join(''));
}
// Other scripts: small groups of two letters (the last one may have three).
function pairs(letters: string[]): string[] {
  const groups: string[] = [];
  for (let i = 0; i < letters.length; i += 2) groups.push(letters.slice(i, i + 2).join(''));
  if (groups.length > 1 && signs(groups[groups.length - 1]!).length === 1) groups.push(groups.splice(-2).join(''));
  return groups;
}
// Groups of 2 to 4 letters: a group of one letter joins the shorter group next to it (when they fit in 4), and a
// longer group is cut in two halves.
function sized(groups: string[]): string[] {
  const size = (g: string) => signs(g).length;
  const out = [...groups];
  for (let i = 0; i < out.length; i++) {
    if (size(out[i]!) !== 1 || out.length === 1) continue;
    const before = i > 0 ? size(out[i - 1]!) : Infinity;
    const after = i < out.length - 1 ? size(out[i + 1]!) : Infinity;
    if (Math.min(before, after) + 1 > MOST) continue;
    if (after <= before) out.splice(i, 2, out[i]! + out[i + 1]!);
    else out.splice(i - 1, 2, out[i - 1]! + out[i]!);
    i--;
  }
  return out.flatMap((g) => {
    const s = signs(g);
    const parts = Math.ceil(s.length / MOST);
    const each = Math.ceil(s.length / parts);
    return Array.from({ length: parts }, (_, n) => s.slice(n * each, (n + 1) * each).join(''));
  });
}
function groupsOf(word: string): string[] {
  const letters = signs(word);
  if (letters.length <= SHORT || SIGN.test(word)) return letters;
  const groups = sized(LATIN.test(word) ? syllables(letters) : pairs(letters));
  // One group would give the word away: two halves.
  return groups.length > 1 ? groups : [letters.slice(0, Math.ceil(letters.length / 2)).join(''), letters.slice(Math.ceil(letters.length / 2)).join('')];
}
// The slots, in order: one per group, and a gap between two words (as in `spellSlots`). Joined, they are the word.
export function spellGroups(word: string): string[] {
  const words = lower(word).trim().split(/\s+/u).filter(Boolean);
  // Every word is cut on its own.
  return words.flatMap((w, i) => [...(i ? [GAP] : []), ...groupsOf(w)]);
}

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
// Spare groups: one of the word's own groups with one letter changed, so it looks like it could belong. Latin: a
// vowel becomes another vowel (hap → hep). Else: a letter becomes a spare letter of the same script.
const SWAP = 'aeiou';
function spareGroups(groups: string[], next: () => number): string[] {
  const own = new Set(groups);
  const letters = spares(groups.flatMap(signs), next);
  const found: string[] = [];
  for (let tries = 0; found.length < SPARE_GROUPS && tries < 40; tries++) {
    const s = signs(groups[Math.floor(next() * groups.length)]!);
    const vowels = s.flatMap((l, i) => (SWAP.includes(l) ? [i] : []));
    const at = vowels.length ? vowels[Math.floor(next() * vowels.length)]! : Math.floor(next() * s.length);
    const to = vowels.length ? SWAP[(SWAP.indexOf(s[at]!) + 1 + Math.floor(next() * 4)) % 5]! : letters[tries % Math.max(1, letters.length)];
    if (!to) continue;
    const made = s.map((l, i) => (i === at ? to : l)).join('');
    if (!own.has(made) && !found.includes(made)) found.push(made);
  }
  return found;
}

// The tiles: the word's groups and the spare ones, mixed (never in the word's own order). A word that keeps single
// letters gets spare letters.
export function spellTiles(word: string): string[] {
  const own = spellGroups(word).filter((g) => g !== GAP);
  const next = random(lower(word));
  const single = own.every((g) => signs(g).length === 1);
  const tiles = [...own, ...(single ? spares(own, next) : spareGroups(own, next))];
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
  }
  if (tiles.slice(0, own.length).join('') === own.join('') && tiles.length > 1) tiles.push(tiles.shift()!);
  return tiles;
}
// How many letters the longest tile of a word has (the boxes are made wide enough for it).
export const longestTile = (tiles: string[]): number => Math.max(1, ...tiles.map((t) => signs(t).length));

// Right when the placed tiles (gaps included, as `spellGroups` gives them) make the word.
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
