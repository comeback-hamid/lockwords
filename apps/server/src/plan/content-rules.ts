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
- Harder never means longer, rarer or more bookish: when two items of the same difficulty fit, take the easier one
  (more common, shorter, more concrete).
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

// The difficulty mix (Hamid, 2026-12-14; docs/product.md 7.8, docs/vocab-engine.md 2.2): "The level of the words is a
// little bit easy. I don't want to change it a lot. For example if they are A1, we go for A1 plus, not A2." A deck is
// 35 % at the learner's level and 65 % a bit above it, with no easy items, from A1 up (Hamid, 2026-12-15; for one day it
// was 10 / 40 / 50). Only the shares changed, not what "a bit above" means. A0 stays as it was: everything is new to
// a brand-new learner. The level itself, the core syllabus and the mix of kinds above do not move.
// History: until 2026-12-07 the shares were 25 / 50 / 25 and "stretch" had no clear meaning, so beginners got long,
// rare items ("la cesta de la compra"); from then beginners had no stretch item and B1+ at most 2. Now "a bit above"
// has one meaning per level (`ABOVE`), and the old guards stay: the rules above, `tooRare` and the judge (plan/level.ts).
export const DIFFICULTY = { at_level: 35, stretch: 65 } as const; // percent of a deck
export type Difficulty = { at_level: number; stretch: number };

// The shares for a deck of any size. null = A0 (no shares). At the level / a bit above (rounded):
// 10 → 3 / 7, 13 → 5 / 8, 20 → 7 / 13, 25 → 9 / 16, 30 → 10 / 20.
export function difficultyCounts(level: LevelCode, size: number): Difficulty | null {
  if (level === 'a0') return null;
  const stretch = Math.round((size * DIFFICULTY.stretch) / 100);
  return { at_level: size - stretch, stretch };
}

// Where a level's words sit among the most common words of a language, as the writer is told (about; single words).
// `easy`: up to here a learner of this level may know the word. `level`: up to here it is right at the level.
// `above`: up to here it is "a bit above", the first part of the next level's own words, never further.
// No numbers for A0 (no shares) and from B2 (mostly collocations and phrases, where a rank says little).
// These are a teacher's bands for the prompt. They are NOT cut-offs for src/plan/data/en-ranks.txt: that list ranks
// forms heard in films, where "spoon" (5,821) and "umbrella" (5,790) look rare. Code cuts only with `tooCommon`
// and `tooRare` (src/plan/level.ts).
export const LEVEL_RANKS: Partial<Record<LevelCode, { easy: number; level: number; above: number }>> = {
  a1: { easy: 300, level: 1000, above: 2000 },
  a2: { easy: 1000, level: 2500, above: 4000 },
  b1: { easy: 2500, level: 5000, above: 7000 },
};

// What "a bit above the level" means, per level: one text for the writer, the level judge and the deck-fit judge.
// The examples are English; the sentence before them says what they stand for in any language.
export const ABOVE: Record<Exclude<LevelCode, 'a0'>, string> = {
  a1: 'the top of A1 and the first step into A2: common, short, everyday words and phrases that a beginner has probably not met yet (in English: "borrow", "cheap", "crowded", "on time", "Can I try it on?")',
  a2: 'the top of A2 and the first step into B1: common everyday words and phrases that an elementary learner has probably not met yet (in English: "appointment", "to complain", "exhausted", "get along with", "It depends.")',
  b1: 'the top of B1 and the first step into B2: common words, collocations and phrases of everyday talk, work and news that an intermediate learner has probably not met yet (in English: "reluctant", "to postpone", "run out of", "take something for granted")',
  b2: 'the top of B2 and the first step into C1: the most common C1 items of educated everyday talk, work and the news, ones a B2 learner has heard but does not use yet (in English: "a trade-off", "in hindsight", "put down roots", "read the fine print", "come across as")',
  c1: 'the top of C1 and the first step into C2: precise, natural items that are still common in speech and in good writing (in English: "nuanced", "to be at odds with", "play it by ear", "a foregone conclusion")',
  c2: 'the top of C2: the finest natural items, still common in educated everyday speech (in English: "a moot point", "to hedge your bets", "to split hairs")',
};
const NEVER = 'It is never a rare, long, bookish or expert word, never a word of a job or a field, and never two levels up. It still belongs to the deck\'s own situation.';
// Hamid's own words for it: "if they are A1, we go for A1 plus, not A2". One small step, with a ceiling the writer and
// the judge can both check: nothing from two levels up (the blind grade of the first eval run found 8 to 15 % of such
// items in A2 and B1 decks before this line was there: "a blessing in disguise", "desencadenar").
const UP = (level: Exclude<LevelCode, 'a0'>, n: number): string | null => LEVELS[LEVELS.indexOf(level) + n]?.toUpperCase() ?? null;
const LEVELS: readonly LevelCode[] = ['a0', 'a1', 'a2', 'b1', 'b2', 'c1', 'c2'];
// A1 to B1: the first run kept idioms a learner cannot guess as "a bit above" ("get the wrong end of the stick" at B1).
const IDIOMS: readonly LevelCode[] = ['a1', 'a2', 'b1'];
const IDIOM = 'An idiom or a saying is almost never a bit above: only one that is very common and whose meaning is easy to guess.';
export const farLevel = (level: Exclude<LevelCode, 'a0'>) => UP(level, 2);
// B2 (Hamid, 2026-12-14, "a little bit, not that much"): "B2 plus, not C1" kept every item at B2 in the blind grade
// (about 25 % above, the same as before the mix), so for B2 the step is named: the most common C1 items, never C2.
const B2_PLUS = 'Think of it as "B2 plus": the most common C1 items, the first ones a C1 course teaches, one small step and never more. Such an item is one a teacher would label C1, not B2, in the own C1 lists of the language (for Spanish the Instituto Cervantes, for German the Goethe lists, and so on): before you answer, check every "stretch" item, and when a B2 course already teaches it, mark it "at_level" and write a common C1 item in its place, so the shares stay. Nothing in the deck is a C2 item.';
export function plusText(level: Exclude<LevelCode, 'a0'>): string {
  const L = level.toUpperCase(), next = UP(level, 1), far = UP(level, 2);
  if (level === 'b2') return B2_PLUS;
  if (!next) return `Think of it as the top of ${L}: one small step, never a show-off word.`;
  return `Think of it as "${L} plus", not ${next}: the easiest, most common part of what comes next, one small step and never more.${far ? ` Nothing in the deck is a ${far} item or higher.` : ''}`;
}
const th = (n: number) => `${n.toLocaleString('en-US')}th`;
// The whole meaning of "a bit above" for a level, with its frequency band where the level has one.
export function aboveText(level: Exclude<LevelCode, 'a0'>): string {
  const r = LEVEL_RANKS[level];
  const ranks = r ? ` Among single words that is about the ${th(r.level)} to the ${th(r.above)} most common words of the language; "at the level" is about the ${th(r.easy)} to the ${th(r.level)}.` : '';
  return `A bit above the level means ${ABOVE[level]}. ${plusText(level)}${ranks} ${NEVER}${IDIOMS.includes(level) ? ` ${IDIOM}` : ''}`;
}

// The shares as the plan writer gets them (items carry a "band"). Empty for A0.
export function difficultyText(level: LevelCode, size: number): string {
  const c = difficultyCounts(level, size);
  if (!c || level === 'a0') return '';
  return `How hard the ${size} items are: ${c.at_level} "at_level" (right at ${level.toUpperCase()} and most likely new to them) and ${c.stretch} "stretch" (a bit above the level). There are no "easy" items (below the level). ${aboveText(level)} The examples only show the level: use one only when it fits the deck.`;
}

// The same shares in plain words, for a prompt whose items carry no band (a deck made in the Kai chat). Empty for A0.
export function difficultyPlain(level: LevelCode, size: number): string {
  const c = difficultyCounts(level, size);
  if (!c || level === 'a0') return '';
  return `Mix the difficulty: about ${c.at_level} items right at their level that are most likely new to them, and about ${c.stretch} items a bit above their level; no easy items (below their level). ${aboveText(level)} The examples only show the level: use one only when it fits the deck.`;
}

// The shares for new words in a deck that is there already (a plan change, src/llm/change-plan.ts). Empty for A0.
export function addedText(level: LevelCode): string {
  if (level === 'a0') return '';
  return `Except in a deck that should get easier: about ${DIFFICULTY.stretch} % of the new items are "stretch" (a bit above the level), the rest are "at_level" (right at the level), and none is "easy". ${aboveText(level)}`;
}

// How a plan deck marks its items. A0: no stretch items (everything is new to them). From A1: no easy items. The answer
// may still hold "easy" (the schema has the three bands): then the item really is easy, and we see it in the numbers.
export const bandRule = (level: LevelCode) =>
  level === 'a0' ? '"band": "easy" or "at_level" (no "stretch" at this level), easiest first.' : '"band": "at_level" or "stretch" (a bit above the level), as hard as the item really is for this learner. Easiest first.';
// Spares replace a word the learner calls too easy (src/review/harder.ts), so from A1 they are all a bit above the level.
// Until 2026-12-15 "one small step above the deck's hardest items": with 65 % a bit above, that would be two steps.
export const sparesRule = (level: LevelCode) =>
  `exactly 5 "spares": other good items for the same situation, ${level === 'a0' ? 'at the same level' : "a bit above the level, as hard as the deck's hardest items and still common, short and everyday (never rare, bookish or expert words, never two levels up)"}, not among its items.`;
