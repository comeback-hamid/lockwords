import type { LevelCode } from './template.js';

// The content recipe (Hamid, 2026-12-07; docs/content-recipe.md, docs/vocab-engine.md 2.2). The one set of rules every
// deck writer gets, and the mix of item kinds per level. Found with the content eval (docs/content-eval.md): with these
// rules no model wrote a heavy A1 item like "la cesta de la compra".
export const CONTENT_RULES = `What good content is:
- Fits the level: every item is new and useful for a learner at this level. Not too easy, not too hard.
- Useful in daily life: language people really say and read today. No rare, bookish or showy words.
- The right mix of item kinds:
  word = one word ("tired", "receipt").
  collocation = words that usually go together ("make a decision", "heavy rain"). A phrasal verb counts as a collocation.
  phrase = a ready sentence or chunk people use ("How much is it?", "I'm running late").
  idiom = the meaning is not the words ("a piece of cake").
- Beginners (A0–A2) learn mostly short, very common words and survival phrases. No idioms. No long compounds:
  for a Spanish A1 learner "la cesta de la compra" is a bad item; "la compra", "hacer la compra" and "¿Cuánto cuesta?" are good.
- Advanced learners (C1–C2) learn mostly collocations, useful phrases and advanced words that are common in speaking
  and reading: "weigh up the options", "on the face of it", "a foregone conclusion", "to play devil's advocate".
  Bad C2 items are rare show-off words like "perspicacious" or "sesquipedalian", and basic words the learner already knows.
- Correct: the meaning is right, the example is natural and shows the item in use, the translation is right and natural.
- Examples are short (at most 12 words), in the language being learned, and contain the item (a changed form is fine).`;

export type Mix = { word: number; collocation: number; phrase: number; idiom: number };
const KINDS = ['word', 'collocation', 'phrase', 'idiom'] as const;

// Per 20 items. A0 learns like A1.
export const MIX: Record<LevelCode, Mix> = {
  a0: { word: 14, collocation: 2, phrase: 4, idiom: 0 },
  a1: { word: 14, collocation: 2, phrase: 4, idiom: 0 },
  a2: { word: 12, collocation: 4, phrase: 4, idiom: 0 },
  b1: { word: 9, collocation: 5, phrase: 5, idiom: 1 },
  b2: { word: 7, collocation: 6, phrase: 5, idiom: 2 },
  c1: { word: 5, collocation: 7, phrase: 6, idiom: 2 },
  c2: { word: 4, collocation: 8, phrase: 6, idiom: 2 },
};

// The mix for a deck of any size: the same shares, rounded so the parts add up to the size (largest remainder).
// A level with no idioms never gets one by rounding.
export function mixCounts(level: LevelCode, size: number): Mix {
  const base = MIX[level];
  const exact = KINDS.map((k) => (base[k] * size) / 20);
  const out = exact.map(Math.floor);
  const order = KINDS.map((_, i) => i).filter((i) => base[KINDS[i]!] > 0).sort((a, b) => exact[b]! - out[b]! - (exact[a]! - out[a]!));
  for (let left = size - out.reduce((s, n) => s + n, 0), at = 0; left > 0; left--, at++) out[order[at % order.length]!]!++;
  return { word: out[0]!, collocation: out[1]!, phrase: out[2]!, idiom: out[3]! };
}

const named = (n: number, one: string, many: string) => (n === 0 ? `no ${many}` : `${n} ${n === 1 ? one : many}`);

export function mixText(level: LevelCode, size: number): string {
  const m = mixCounts(level, size);
  return `The mix for ${size} items: ${named(m.word, 'word', 'words')}, ${named(m.collocation, 'collocation', 'collocations')}, ${named(m.phrase, 'phrase', 'phrases')}, ${named(m.idiom, 'idiom', 'idioms')}. Order the items from easiest to hardest.`;
}

const beginner = (level: LevelCode) => level === 'a0' || level === 'a1' || level === 'a2';

// How a plan deck marks its items. No stretch items for beginners: they pushed the model to long, rare items.
export const bandRule = (level: LevelCode) =>
  beginner(level) ? '"band": "easy" or "at_level" (no "stretch" at this level), easiest first.' : '"band": "easy" or "at_level"; "stretch" for at most 2 items a little above the level. Easiest first.';
export const sparesRule = (level: LevelCode) =>
  `exactly 5 "spares": other good items for the same situation, ${beginner(level) ? 'at the same level' : 'at the level or a little above it'}, not among its items.`;
