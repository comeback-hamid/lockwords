import { readFileSync } from 'node:fs';

import { aboveText, DIFFICULTY, farLevel } from './content-rules.js';
import { askJson, JUDGE_MODEL, list, obj, str, type Fetch } from './model.js';
import { ITEM_KINDS, type LevelCode, type SkeletonDeck, type SkeletonItem } from './template.js';

// The level check (docs/v2/round-3.md part A): before a learner sees a deck, every word is checked against their level.
// 1. Frequency: an English single word that is among the most common words is too easy from B1 up (docs/vocab-engine.md).
// 2. A judge model, for phrases and for every deck a model wrote for this learner (tailored, own, changed decks).
// A word that is too easy is swapped for one of the deck's spare words, or for the judge's harder word.
// Template decks were checked once, when they were made (scripts/level-eval.ts). At making time they get step 1 only.

// Rank of English word forms, most common first: FrequencyWords (OpenSubtitles 2018), the same source as the word test.
let RANKS: Map<string, number> | null = null;
const ranks = () =>
  (RANKS ??= new Map(
    readFileSync(new URL('./data/en-ranks.txt', import.meta.url), 'utf8')
      .split('\n')
      .filter((l) => l && !l.startsWith('#'))
      .map((w, i) => [w, i + 1] as const),
  ));

// The word as a dictionary shows it, without "to" or an article: "to commend" → "commend", "the charger" → "charger".
const bare = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/^(to|the|a|an)\s+/, '')
    .replace(/[.!?,]+$/, '');

// How common an English single word is (1 = the most common). null = a phrase, or not among the 8,000 most common forms.
// A plural counts as its singular: "decisions" is as easy as "decision". No other stems: "willing", "namely" and "dated"
// are words of their own, not "will", "name" and "date" (a common form of a word is in the list by itself).
export function rankOf(text: string): number | null {
  const w = bare(text);
  if (!w || /\s/.test(w)) return null;
  const r = ranks();
  const plural = [w.endsWith('ies') ? `${w.slice(0, -3)}y` : null, w.endsWith('es') ? w.slice(0, -2) : null, w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : null];
  const found = [w, ...plural].map((f) => (f ? r.get(f) : undefined)).filter((n): n is number => n != null);
  return found.length ? Math.min(...found) : null;
}

// A single word more common than this is too easy for a learner who starts at this level. 0 = no floor.
// B1: the band text says "nothing among the 1,500 most common", kept a little lower because subtitles over-rank talk
// words. B2 and up: the round-3 bar, "no word of an advanced plan in the 2,000 most common words".
export const LEVEL_FLOOR: Record<LevelCode, number> = { a0: 0, a1: 0, a2: 300, b1: 1200, b2: 2000, c1: 2000, c2: 3000 };

export const isEnglish = (language: string) => ['en', 'english'].includes(language.trim().toLowerCase());

// Too easy by frequency alone (English only).
export function tooCommon(text: string, from: LevelCode): boolean {
  const floor = LEVEL_FLOOR[from];
  if (!floor) return false;
  const rank = rankOf(text);
  return rank != null && rank <= floor;
}

// A rare single word for a beginner (A0–A2, English): not among the 8,000 most common forms. Used only on theme decks
// (src/plan/syllabus.ts): the subtitle list misses some everyday words ("carrot", "toothbrush"), so a core deck is
// never cut by it; a theme deck should hold only the most common words of its field.
export function tooRare(text: string, from: LevelCode): boolean {
  if (!(from === 'a0' || from === 'a1' || from === 'a2')) return false;
  const w = bare(text);
  return !!w && /^[a-z]+$/.test(w) && rankOf(w) == null;
}

// The judge: which items a learner at this level already knows, and a harder item for the same situation for each.
// `way`: 'easy' = the learner knows it already (the default), 'hard' = above the level (A2 and B1 only, Hamid 2026-12-08),
// 'theme' = a theme trap (A0–B1, Hamid 2026-12-13): there only because of a job, study field, hobby or exam, and a
// language teacher would not teach it at this level ("voltage" for an A1 student of electrical engineering).
export type LevelVerdict = { text: string; replacement: { text: string; kind: string } | null; way?: 'easy' | 'hard' | 'theme' };
// The teacher's view of a whole deck (A0–B1): would a language teacher teach this deck at this level?
export type TeacherVerdict = { fit: boolean; note: string };
export type JudgeAnswer = { verdicts: LevelVerdict[]; teacher?: TeacherVerdict | null };
export type LevelJudge = { judge(input: { language: string; from: LevelCode; knownWords: number | null; deck: SkeletonDeck }): Promise<LevelVerdict[] | JudgeAnswer> };

const CEFR_WORDS: Record<LevelCode, string> = {
  a0: 'a complete beginner',
  a1: 'a beginner (A1)',
  a2: 'an elementary learner (A2)',
  b1: 'an intermediate learner (B1)',
  b2: 'an upper-intermediate learner (B2)',
  c1: 'an advanced learner (C1)',
  c2: 'a near-native learner (C2)',
};
export const JUDGE_SYSTEM = 'You check vocabulary decks of a language-learning app against the learner’s level. You are strict about words that are too easy, and for elementary to upper-intermediate learners about words that are too hard, and careful that every new item is real, common enough to be useful, and correctly spelled.';
// A1 to B2 are also checked for items above the level. B2 since the content test of 2026-12-10: a B2 learner got
// "remit" and "be in someone's wheelhouse", C1 items the judge let through. A1 since 2026-12-14 (Hamid's mix: most of a
// deck is a bit above the level, so the check that stops "more than a bit" runs wherever the mix does). A0 has no
// stretch items and is judged for theme traps only.
const checksHard = (from: LevelCode) => from === 'a1' || from === 'a2' || from === 'b1' || from === 'b2';
// The mix as the judge must know it (Hamid, 2026-12-14): a bit above is right; only more than that is too hard.
const MIX_FOR_JUDGE = (from: Exclude<LevelCode, 'a0'>) =>
  `About ${DIFFICULTY.stretch} % of the deck is a bit above the level on purpose, and the rest is right at the level. ${aboveText(from)} Do not list such an item: it is right for this deck.${farLevel(from) ? ` But an item that learners normally meet at ${farLevel(from)} or higher is never a bit above: list it as too hard.` : ''}${from === 'b1' ? ' The deck may hold one idiom, and it is judged like every item: an idiom whose meaning a B1 learner cannot guess from its words ("a blessing in disguise", "get the wrong end of the stick") is too hard; give a very common one that is easy to guess ("for the best", "get it wrong").' : ''}`;
// A0 to B1 are also checked as a language teacher would (Hamid, 2026-12-13; docs/v2/personalization-traps.md).
export const checksTeacher = (from: LevelCode) => from === 'a0' || from === 'a1' || from === 'a2' || from === 'b1';
const TEACHER = (from: LevelCode, language: string) => `Then look at the deck as a language teacher with a ${from.toUpperCase()} student. Set "teacherFit" to true when a good teacher would teach this deck, with these items, to any learner at this level as part of a normal syllabus (everyday life first: greetings, numbers, family, food, home, daily routine, shopping, places, feelings${from === 'b1' ? '; at B1 also experiences, plans, opinions, work and study in plain words' : ''}), and to false when the deck follows the learner's job, study field, hobby or exam further than this level allows.${from === 'b1' ? ' At B1 a deck for the learner\'s job or field is fine after the core topics when its words are plain words a B1 learner meets at that work ("bug", "deadline", "run a test" for a software engineer); only experts\' words are traps.' : ''} "teacherNote": one short line, why.
List in "themeTrap" the items that are in the deck only because of a job, a field of study, a hobby or an exam, and that a teacher would not teach at this level: a word of experts, of a trade or of an exam (for an A1 student of electrical engineering: "voltage", "circuit breaker", "transformer", "light bulb"; "electricity", "engineer" and "university" are fine). For each, a "replacement": one everyday item in ${language} at this level for the same deck, not in the list above, as a dictionary shows it, with its "kind".`;
const HARD_FOR = (from: LevelCode, language: string) =>
  from === 'b2'
    ? `${MIX_FOR_JUDGE(from)}
Then list in "tooHard" the items that are more than a bit above, too hard for this upper-intermediate learner: any C2 item, and a C1 item that is a formal, legal or office word most B2 learners have not met (like "remit"), an idiom or slang mostly native speakers use (like "be in someone's wheelhouse"), or a rare, literary or technical word. A topic or a job never makes such an item right for B2. A common C1 item of everyday talk, work or the news (like "a trade-off", "in hindsight") is a bit above: it is right, do not list it. Useful B2 collocations and phrasal verbs are fine.
For each item that is too hard, give a "replacement": one item in ${language} for the same situation that is a bit above B2 as said above, not in the list above, as a dictionary shows it, with its "kind".`
    : `${MIX_FOR_JUDGE(from as 'a1' | 'a2' | 'b1')}
Then list in "tooHard" the items that are more than a bit above, too hard for this learner: not an everyday word or phrase that most native speakers say every week, or one a learner at this level would rarely meet: a long compound, a word of experts, ads or forms, a formal or written-only word, an item two levels up. A topic never makes a hard word right. When you are not sure whether an item is a bit above or too hard, look at its form: a short, common, concrete item stays; a long or rare one goes.
For each item that is too hard, give a "replacement": one easier, very common item in ${language} for the same situation, not in the list above, as a dictionary shows it, with its "kind".`;
// A0–A2 (coordinator, 2026-12-13): the judge's too-easy list is not used. It swapped core everyday words ("morgens",
// "heißen") for rarer ones ("plaudern", "der Smalltalk"). Only the frequency floor (`tooCommon`, docs/vocab-engine.md
// 2.6) makes a beginner's word too easy.
export const judgesEasy = (from: LevelCode) => !(from === 'a0' || from === 'a1' || from === 'a2');
export function judgePrompt({ language, from, knownWords, deck }: Parameters<LevelJudge['judge']>[0]): string {
  const items = deck.items.map((i) => `- ${i.text} (${i.kind})`).join('\n');
  if (!judgesEasy(from))
    return `The learner is ${CEFR_WORDS[from]} of ${language}${knownWords != null ? `; a word test says they know about ${knownWords.toLocaleString('en-US')} of the 5,000 most common words` : ''}.
The deck "${deck.title}"${deck.situation ? ` (${deck.situation})` : ''} has these items:
${items}

This learner is a beginner, so nothing is too easy: leave "tooEasy" empty. Everyday basic words are what they need.${checksHard(from) ? `\n${HARD_FOR(from, language)}` : ''}${checksTeacher(from) ? `\n${TEACHER(from, language)}` : ''}`;
  return `The learner is ${CEFR_WORDS[from]} of ${language}${knownWords != null ? `; a word test says they know about ${knownWords.toLocaleString('en-US')} of the 5,000 most common words` : ''}.
The deck "${deck.title}"${deck.situation ? ` (${deck.situation})` : ''} has these items:
${items}

List only the items that are too easy for this learner: they surely know and use them already, so learning them is a waste of their time. A basic word is too easy even when the topic needs it, unless the item is a fixed phrase they would not know. A common word inside a less common phrase, collocation or idiom is fine. The deck has no easy items on purpose: about ${DIFFICULTY.at_level} % is right at the level and about ${DIFFICULTY.stretch} % a bit above it. An item at the level that they may know is fine; list only what they surely know. When the learner is a beginner, nothing is too easy.
For each item that is too easy, give a "replacement": one harder item in ${language} for the same situation, right for this level, not in the list above, as a dictionary shows it (at most 60 characters), with its "kind" (${ITEM_KINDS.join(', ')}).${
    checksHard(from) ? `\n${HARD_FOR(from, language)}` : ''
  }${checksTeacher(from) ? `\n${TEACHER(from, language)}` : ''}`;
}
const VERDICTS = list(obj({ text: str, replacement: obj({ text: str, kind: { type: 'string', enum: ITEM_KINDS } }) }));
const JUDGE_SCHEMA = obj({ tooEasy: VERDICTS, tooHard: VERDICTS });
const TEACHER_SCHEMA = obj({ tooEasy: VERDICTS, tooHard: VERDICTS, teacherFit: { type: 'boolean' }, teacherNote: str, themeTrap: VERDICTS });

export function claudeLevelJudge(apiKey: string, fetchFn: Fetch = fetch, timeoutMs = 20_000): LevelJudge {
  return {
    async judge(input) {
      const teacher = checksTeacher(input.from);
      const raw = (await askJson({ apiKey, fetchFn, model: JUDGE_MODEL, system: JUDGE_SYSTEM, prompt: judgePrompt(input), schema: teacher ? TEACHER_SCHEMA : JUDGE_SCHEMA, maxTokens: 3000, timeoutMs })) as { tooEasy?: unknown; tooHard?: unknown; teacherFit?: unknown; teacherNote?: unknown; themeTrap?: unknown };
      if (!Array.isArray(raw.tooEasy)) throw new Error('judge answer has no list');
      const hard = checksHard(input.from) && Array.isArray(raw.tooHard) ? raw.tooHard : [];
      const traps = teacher && Array.isArray(raw.themeTrap) ? raw.themeTrap : [];
      const read = (way: 'easy' | 'hard' | 'theme') => (x: unknown): LevelVerdict[] => {
        const v = x as { text?: unknown; replacement?: { text?: unknown; kind?: unknown } };
        if (typeof v.text !== 'string') return [];
        const r = v.replacement;
        const text = typeof r?.text === 'string' ? r.text.trim() : '';
        const kind = typeof r?.kind === 'string' && (ITEM_KINDS as readonly string[]).includes(r.kind) ? r.kind : 'word';
        return [{ text: v.text, replacement: text && text.length <= 60 ? { text, kind } : null, way }];
      };
      // A beginner's deck (A0–A2) is never too easy (the prompt says so; a slip is not followed).
      const easy = judgesEasy(input.from) ? raw.tooEasy : [];
      const verdicts = [...easy.flatMap(read('easy')), ...hard.flatMap(read('hard')), ...traps.flatMap(read('theme'))];
      if (!teacher || typeof raw.teacherFit !== 'boolean') return verdicts;
      return { verdicts, teacher: { fit: raw.teacherFit, note: typeof raw.teacherNote === 'string' ? raw.teacherNote.trim().slice(0, 300) : '' } };
    },
  };
}

// Tests and local runs with no key: nothing is too easy for the judge (the frequency step still runs).
export const fixtureLevelJudge: LevelJudge = { judge: async () => [] };

const key = (text: string) => text.trim().toLocaleLowerCase();

export type LevelOptions = {
  language: string;
  from: LevelCode;
  knownWords?: number | null;
  judge?: LevelJudge; // none = the frequency step only
  judged?: (deck: SkeletonDeck, at: number) => boolean; // which decks go to the judge (default: all)
  taken?: readonly string[]; // words the learner has elsewhere: a swap never brings one of them in
  // The teacher check (A0–B1, Hamid 2026-12-13): beginners' decks go to the judge too, for theme traps only.
  // None = A0–A1 decks are not judged (older callers).
  teacher?: boolean;
};
// `traps`: the theme traps among `swapped` (the teacher check). `atEnd`: the new item went to the end of the deck.
export type LevelReport = { swapped: { deck: string; from: string; to: string | null; atEnd?: true }[]; judgeFailed: number; teacher: { deck: string; fit: boolean; note: string }[]; traps: { deck: string; from: string; to: string | null }[] };

// Checks the decks and swaps the words that are too easy. A too-easy word takes the deck's first spare that fits the
// level, then the judge's harder word; with neither it leaves the deck. The harder word goes to the end of the deck
// (Hamid, 2026-12-14), so the learner meets it after the deck's other words; a too-hard or theme-trap word's
// easier item keeps its place. A judge that fails or is slow never fails the
// plan: that deck keeps the frequency step only. Never throws.
export async function checkLevel(decks: SkeletonDeck[], o: LevelOptions): Promise<{ decks: SkeletonDeck[]; report: LevelReport }> {
  const english = isEnglish(o.language);
  const report: LevelReport = { swapped: [], judgeFailed: 0, teacher: [], traps: [] };
  const seen = new Set<string>([...(o.taken ?? []).map(key), ...decks.flatMap((d) => [...d.items.map((i) => key(i.text)), ...(d.spares ?? []).map((s) => key(s.text))])]);
  const fits = (text: string) => !(english && tooCommon(text, o.from));
  const beginner = (o.from === 'a0' || o.from === 'a1') && !o.teacher;

  // At A0–A2 a too-easy verdict is never followed, whatever judge gave it (judgesEasy).
  const followed = (v: LevelVerdict) => judgesEasy(o.from) || v.way === 'hard' || v.way === 'theme';
  const verdicts = await Promise.all(
    decks.map(async (deck, at): Promise<LevelVerdict[]> => {
      if (!o.judge || beginner || !(o.judged?.(deck, at) ?? true)) return [];
      try {
        const answer = await o.judge.judge({ language: o.language, from: o.from, knownWords: o.knownWords ?? null, deck });
        if (Array.isArray(answer)) return answer.filter(followed);
        if (answer.teacher) report.teacher.push({ deck: deck.title, ...answer.teacher });
        return answer.verdicts.filter(followed);
      } catch {
        report.judgeFailed++;
        return [];
      }
    }),
  );

  const out = decks.map((deck, at) => {
    const judged = new Map(verdicts[at]!.map((v) => [key(v.text), v.replacement] as const));
    // A theme trap is swapped like a word that is too hard: the judge's everyday item first.
    const tooHard = new Set(verdicts[at]!.filter((v) => v.way === 'hard' || v.way === 'theme').map((v) => key(v.text)));
    const traps = new Set(verdicts[at]!.filter((v) => v.way === 'theme').map((v) => key(v.text)));
    const spares = (deck.spares ?? []).filter((s) => fits(s.text) && !judged.has(key(s.text)));
    const items: SkeletonItem[] = [];
    const atEnd: SkeletonItem[] = [];
    for (const item of deck.items) {
      const easy = !fits(item.text) || judged.has(key(item.text));
      if (!easy) {
        items.push(item);
        continue;
      }
      const offered = judged.get(key(item.text));
      const fresh = offered && fits(offered.text) && !seen.has(key(offered.text)) ? offered : null;
      // Too hard: the judge's easier item first (a spare may be as hard). Too easy: a spare first, then the judge's.
      const hard = tooHard.has(key(item.text));
      const spare = hard && fresh ? undefined : spares.shift();
      const next = spare ? { text: spare.text, kind: spare.kind } : fresh ? { text: fresh.text, kind: fresh.kind as SkeletonItem['kind'] } : null;
      if (next) {
        seen.add(key(next.text));
        // The band says how hard the new item is, not the old one (Hamid's mix, 2026-12-14): a spare is
        // a bit above the level, like the deck's hardest items; the judge's own item is written for the level. A0 has no stretch.
        (hard ? items : atEnd).push({ text: next.text, kind: next.kind, band: spare ? (o.from === 'a0' ? item.band : 'stretch') : 'at_level' });
      }
      report.swapped.push({ deck: deck.title, from: item.text, to: next?.text ?? null, ...(next && !hard ? { atEnd: true as const } : {}) });
      if (traps.has(key(item.text))) report.traps.push({ deck: deck.title, from: item.text, to: next?.text ?? null });
    }
    return { ...deck, items: [...items, ...atEnd], spares };
  });
  return { decks: out, report };
}
