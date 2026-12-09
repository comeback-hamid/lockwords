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
  phrase = a short fixed chunk people use ("How much is it?", "thank you", "I'm running late").
  idiom = the meaning is not the words ("a piece of cake").
- An item is a word or a short phrase, never a whole sentence made to show a word: "This is my mother." is not an item;
  "mother" or "my mother" is. No full stop at the end. A question phrase keeps its question mark.
- A bit easy is better than a bit hard: when two items fit, take the easier one (more common, shorter, more concrete).
- Beginners (A0–A2) learn mostly short, very common words and survival phrases. No idioms. No long compounds:
  for a Spanish A1 learner "la cesta de la compra" is a bad item; "la compra", "hacer la compra" and "¿Cuánto cuesta?" are good.
- A0–B1: every item is an everyday word or phrase that most native speakers say every week, and that a learner of this
  level meets in a simple talk, sign or message. Not the words of an expert, an ad or a form. A topic never makes a hard
  word right: for an A2 learner looking for a flat, "die Wohnung", "die Miete", "das Zimmer", "die Küche", "der Balkon"
  and "Wie hoch ist die Miete?" are good; "das Dachgeschoss", "die Wohnfläche", "die Einbauküche" and "die Suche
  eingrenzen" are too hard (Hamid, 2026-12-08: content a bit easier in general).
- Advanced learners (C1–C2) learn mostly collocations, useful phrases and advanced words that are common in speaking
  and reading: "weigh up the options", "on the face of it", "a foregone conclusion", "to play devil's advocate".
  Bad C2 items are rare show-off words like "perspicacious" or "sesquipedalian", and basic words the learner already knows.
- Correct: the meaning is right, the example is natural and shows the item in use, the translation is right and natural.
- Examples are short (at most 12 words), in the language being learned, and contain the item (a changed form is fine).
  Every other word of an example is easier than the item, so the item is the only new thing in it.`;

// V3 batch 0 (Hamid, 2026-12-08, screenshot 6-arabic-card.png): Arabic cards came without their vowel marks, which a
// learner needs to read a word (LOCKWORDS-V1.md: "Arabic: vowel marks (harakat) shown"). Given to every prompt that
// writes words or sentences in the learned language. Empty for a language that needs nothing.
const isArabic = (language: string) => ['ar', 'arabic'].includes(language.trim().toLowerCase());
export const scriptRule = (language: string) =>
  isArabic(language) ? 'Write all Arabic (items, examples, sentences, options) with full vowel marks (harakat), as in a learner\'s book: صَبَاحُ الْخَيْرِ, not صباح الخير.' : '';

// V3 batch 0: a whole sentence came as a card ("این مادرم است."). Caught by code too, not only by the prompt: an item
// that ends with a full stop (one word with a dot, like "etc.", is an abbreviation), or that has more words than a
// short phrase (6 for A0–A2, 8 from B1, as the template rules say).
const SENTENCE_END = /[.。۔]$/u;
export function looksLikeSentence(text: string, level?: LevelCode): boolean {
  const t = text.trim();
  const words = t.split(/\s+/u).filter(Boolean).length;
  if (/[。۔]$/u.test(t) || (SENTENCE_END.test(t) && words > 1)) return true;
  return words > (level && beginnerLevel(level) ? 6 : 8);
}
const beginnerLevel = (level: LevelCode) => level === 'a0' || level === 'a1' || level === 'a2';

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
