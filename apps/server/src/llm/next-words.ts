import { z } from 'zod';

import { CONTENT_RULES, looksLikeSentence, scriptRule } from '../plan/content-rules.js';
import type { Learner } from '../plan/learner.js';
import { askJson, list, obj, str, STRONG_MODEL, type Fetch } from '../plan/model.js';
import { ITEM_KINDS, journey, levelCode } from '../plan/template.js';
import { promptLanguage } from './make-deck.js';
import { learnerLines } from './tailor-plan.js';

// AI task (V3 batch 0, Hamid 2026-12-08, feedback F 23–25): "too easy" / "too hard" changes only the next 10 cards,
// never the plan. For each of those words the model gives one other item for the same deck and situation, one step
// easier or harder. The decks, their titles and their order stay as they are.
export type Way = 'easier' | 'harder';
export type NextWord = { word: string; kind: string | null; deck: string; situation: string | null };
export type RawSwap = { word?: unknown; replacement?: unknown; kind?: unknown };
export type Swap = { from: string; text: string; kind: (typeof ITEM_KINDS)[number] };
export type NextWordsMaker = { swaps(learner: Learner, way: Way, words: NextWord[], taken: string[]): Promise<RawSwap[]> };

const key = (s: string) => s.trim().toLocaleLowerCase();
const text = (x: unknown) => (typeof x === 'string' ? x.replace(/\*/g, '').trim() : '');

// Never trust the model: a swap is kept only when it is a real new item (not empty, not over 60 characters, not a
// sentence, not the same word, not a word the learner already has or another swap took). A word with no good swap keeps
// its card as it is.
export function checkSwaps(words: NextWord[], raw: RawSwap[], taken: string[], learner: Pick<Learner, 'level' | 'cefr'>): Swap[] {
  const level = levelCode(learner);
  const used = new Set([...taken, ...words.map((w) => w.word)].map(key));
  const out: Swap[] = [];
  for (const [at, w] of words.entries()) {
    const r = raw.find((x) => key(text(x?.word)) === key(w.word)) ?? (raw.length === words.length ? raw[at] : undefined);
    const item = text(r?.replacement);
    if (!item || item.length > 60 || looksLikeSentence(item, level) || used.has(key(item))) continue;
    used.add(key(item));
    const kind = (ITEM_KINDS as readonly string[]).includes(text(r?.kind)) ? (text(r?.kind) as Swap['kind']) : 'word';
    out.push({ from: w.word, text: item, kind });
  }
  return out;
}

export const NEXT_WORDS_SYSTEM = `You plan vocabulary for one learner of a language-learning app. You change single words of their plan: each new word is for the same deck and situation, one step easier or harder. You are careful: every word is real, common and correctly spelled.\n\n${CONTENT_RULES}`;

export function nextWordsPrompt(l: Learner, way: Way, words: NextWord[], taken: string[]): string {
  const language = promptLanguage(l.learningLanguage);
  const { from, to } = journey(levelCode(l));
  const step =
    way === 'easier'
      ? 'The learner said the words are too hard. Give each item an easier one: more common, shorter, more concrete, still useful in this situation.'
      : 'The learner said the words are too easy. Give each item a harder one: one step up, less common but still useful in this situation. Never rare or bookish.';
  return `The learner:
${learnerLines(l, from, to)}

${step}
The next ${words.length} items of their plan, with their deck:
${words.map((w, i) => `${i + 1}. ${w.word} (deck "${w.deck}"${w.situation ? `: ${w.situation}` : ''})`).join('\n')}

For each item, in the same order: "word" = the item exactly as given, "replacement" = the new item in ${language} (as a dictionary shows it, a word or a short phrase, never a sentence), "kind" (${ITEM_KINDS.join(', ')}).
${taken.length ? `The learner already has these items. Do not use any of them, in any form:\n${taken.join(' · ')}\n` : ''}${scriptRule(l.learningLanguage)}`.trim();
}

const SCHEMA = obj({ swaps: list(obj({ word: str, replacement: str, kind: { type: 'string', enum: [...ITEM_KINDS] } })) });
const Answer = z.object({ swaps: z.array(z.record(z.string(), z.unknown())) });

export function claudeNextWordsMaker(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): NextWordsMaker {
  return {
    async swaps(learner, way, words, taken) {
      const raw = await askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: NEXT_WORDS_SYSTEM, prompt: nextWordsPrompt(learner, way, words, taken), schema: SCHEMA, maxTokens: 4000, timeoutMs: 90_000 });
      return Answer.parse(raw).swaps as RawSwap[];
    },
  };
}

// The stand-in for tests and local runs with no key.
export const fixtureNextWordsMaker: NextWordsMaker = {
  swaps: async (_learner, way, words) => words.map((w) => ({ word: w.word, replacement: `${w.word} ${way === 'easier' ? 'easy' : 'hard'}`, kind: 'word' })),
};
