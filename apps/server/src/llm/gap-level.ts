import type { Learner } from '../plan/learner.js';
import { askJson, JUDGE_MODEL, list, obj, str, type Fetch } from '../plan/model.js';
import { levelCode } from '../plan/template.js';
import { promptLanguage } from './make-deck.js';
import { GAP, wantsGapTranslation, type QuickCheckMaker, type RawCheck } from './quick-checks.js';

// The level check of the gap sentences (walkthrough 2026-12-08: an A1 Spanish sentence was "No quiero pescado;
// prefiero ______ con su piel y sus alas.", and "piel" and "alas" are not A1). Every other word of a gap sentence must
// be at or below the learner's level (docs/product.md 7.2). The writer is told so (quick-checks.ts); a second model
// from another company (Claude Fable) then reads the sentences, names the words above the level, and writes a too-hard
// sentence again; a new sentence is read again, at most twice. A sentence still too hard after that, or a new
// sentence that is not whole (not exactly one gap, too long), leaves the gap check out: the word keeps its pick the
// meaning. A judge that fails or is slow keeps the sentences as written.
// `translation`: for a learner at A0 or A1, the new sentence in their own language, the item's words in *asterisks*.
export type GapVerdict = { word: string; hardWords: string[]; sentence: string; translation?: string };
export type GapJudge = { check(learner: Learner, items: { word: string; sentence: string }[]): Promise<GapVerdict[]> };

const MAX_SENTENCE = 240;
const key = (s: unknown) => (typeof s === 'string' ? s.trim().toLocaleLowerCase() : '');
const whole = (s: string) => s.length > 0 && s.length <= MAX_SENTENCE && s.split(GAP).length === 2;

// The checks of a deck with every gap sentence at the learner's level. Never throws: a failed judge keeps what it has.
export async function checkGapLevel(judge: GapJudge, learner: Learner, raw: RawCheck[]): Promise<RawCheck[]> {
  const items = raw.flatMap((r) => (r && typeof r.word === 'string' && typeof r.gap_sentence === 'string' && r.gap_sentence.trim() ? [{ word: r.word, sentence: r.gap_sentence.trim() }] : []));
  let out = raw;
  // A sentence written again is read once more (the live A1 run of 2026-12-08: 10 of 60 new sentences still had a word
  // above A1). One that is still too hard after the second new one is left out.
  for (let round = 0, todo = items; round < 3 && todo.length > 0; round++) {
    let verdicts: GapVerdict[];
    try {
      verdicts = await judge.check(learner, todo);
    } catch (error) {
      console.warn(`gap level check failed, the sentences stay: ${error instanceof Error ? error.message : String(error)}`);
      return out;
    }
    const asked = new Set(todo.map((t) => key(t.word)));
    const byWord = new Map(verdicts.filter((v) => v.hardWords.length > 0 && asked.has(key(v.word))).map((v) => [key(v.word), v]));
    const last = round === 2;
    out = out.map((r): RawCheck => {
      const verdict = r ? byWord.get(key(r.word)) : undefined;
      if (!verdict) return r;
      const sentence = verdict.sentence.trim().replace(/_{2,}/g, GAP);
      // A new sentence never keeps the translation of the old one: the judge's own, or none.
      return { ...r, gap_sentence: !last && whole(sentence) ? sentence : null, gap_translation: verdict.translation?.trim() || null };
    });
    todo = out.flatMap((r) => (r && byWord.has(key(r.word)) && r.gap_sentence ? [{ word: String(r.word), sentence: r.gap_sentence }] : []));
  }
  return out;
}

// A check maker whose gap sentences are checked before they are given (spare words, next-cards swaps, decks prepared
// ahead). The first deck of a new plan does not wait for it: src/plan/prepare.ts `gapLater`.
export function levelCheckedCheckMaker(maker: QuickCheckMaker, judge: GapJudge): QuickCheckMaker {
  return { checks: async (learner, words, optionsIn) => checkGapLevel(judge, learner, await maker.checks(learner, words, optionsIn)), ...(maker.short ? { short: (learner, items, language) => maker.short!(learner, items, language) } : {}) };
}

export const GAP_LEVEL_SYSTEM = 'You are a strict, careful language teacher. You check that test sentences for learners use only words they already know.';

export function gapLevelPrompt(l: Learner, items: { word: string; sentence: string }[]): string {
  const language = promptLanguage(l.learningLanguage), level = levelCode(l).toUpperCase().replace('A0', 'A0 (complete beginner)');
  return `A learner of ${language} at level ${level} gets these fill-the-gap sentences. ${GAP} is where the learner puts the item.
${items.map((x, i) => `${i + 1}. item: ${x.word} | sentence: ${x.sentence}`).join('\n')}

Every word of a sentence other than the item must be at or below level ${level}: a word a ${level} learner of ${language} already knows. Names of people and places are fine.
For each sentence, give "word" (the item exactly as above), "hard_words" (each word of the sentence above level ${level}; an empty list when there is none) and "sentence": when hard_words is not empty, the sentence written again with only words at or below level ${level}, at most 12 words, natural ${language}, with ${GAP} exactly once where the item goes, so the item is the only good answer; else an empty string.${wantsGapTranslation(l) ? ` With a new sentence also give "translation": that whole sentence (with the item in it) in ${promptLanguage(l.nativeLanguage)}, the words that translate the item wrapped in single asterisks, exactly once; else an empty string.` : ''}`;
}

const SCHEMA = obj({ sentences: list(obj({ word: str, hard_words: list(str), sentence: str, translation: str }, ['word', 'hard_words', 'sentence'])) });

export function claudeGapJudge(apiKey: string, fetchFn: Fetch = fetch, timeoutMs = 45_000): GapJudge {
  return {
    async check(learner, items) {
      const raw = (await askJson({ apiKey, fetchFn, model: JUDGE_MODEL, system: GAP_LEVEL_SYSTEM, prompt: gapLevelPrompt(learner, items), schema: SCHEMA, maxTokens: 6000, timeoutMs })) as { sentences?: unknown };
      if (!Array.isArray(raw.sentences)) throw new Error('gap level answer has no list');
      return raw.sentences.flatMap((x): GapVerdict[] => {
        const v = x as Record<string, unknown>;
        if (typeof v.word !== 'string' || !v.word.trim()) return [];
        const hardWords = Array.isArray(v.hard_words) ? v.hard_words.filter((w): w is string => typeof w === 'string' && w.trim() !== '') : [];
        return [{ word: v.word, hardWords, sentence: typeof v.sentence === 'string' ? v.sentence : '', ...(typeof v.translation === 'string' && v.translation.trim() ? { translation: v.translation } : {}) }];
      });
    },
  };
}
