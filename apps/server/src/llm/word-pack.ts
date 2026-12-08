import { z } from 'zod';

import type { WordPack } from '../onboarding/estimate.js';
import { askJson, list, obj, str, STRONG_MODEL } from '../plan/model.js';

// AI task: the word test for a typed language that has no word file (docs/vocab-engine.md section 1.3).
// 20 different real words in each of 3 bands of dictionary words: A = top 1,000, B = 1,000–2,500, C = 2,500–5,000.
// Null = not a real language, or the call failed. The caller then skips the test, so onboarding never blocks.
export type WordPackMaker = { make(language: string): Promise<WordPack | null> };

const twenty = z.array(z.string().trim().min(1).max(40)).length(20).refine((l) => new Set(l.map((w) => w.toLowerCase())).size === 20, 'words must be different');
export const WordPackSchema = z.object({ known: z.boolean(), A: twenty, B: twenty, C: twenty });

// Port of the funnel's "langpack" prompt (~/apps/lockwords-fn/netlify/functions/lw-ai.mjs), test part only.
export const wordPackPrompt = (language: string) =>
  `A learner typed this as a language: "${language}". It may be misspelled or written in another language; work out which language they mean. Use the standard written form of that language, in its usual script.\n` +
  `If it is not a real human language, answer {"known": false, "A": [], "B": [], "C": []}.\n` +
  `Otherwise make a yes/no "which words do you know" test: exactly 20 different real words in EACH of A, B and C (60 words in total). ` +
  `A = among the 1,000 most common dictionary words, B = about 1,000–2,500, C = about 2,500–5,000; in each list order the words from most to least common. ` +
  `Dictionary forms (verbs in the infinitive, nouns singular, with the article only if learners normally see one). No names, numbers, swear words or function words. No two words from the same family. Single words, no translations.\n` +
  `Answer with JSON only: {"known": true, "A": string[], "B": string[], "C": string[]}`;

// The strongest models (Hamid, 2026-12-08): gpt-6.2-astra with an OpenAI key, Claude Fable as the backup. Made once per
// language (the store keeps it), so only the first learner of a language waits for it.
const TIMEOUT_MS = 90_000;
const SCHEMA = obj({ known: { type: 'boolean' }, A: list(str), B: list(str), C: list(str) });

export function claudeWordPackMaker(apiKey: string, fetchFn: typeof fetch = fetch, openaiKey?: string): WordPackMaker {
  return {
    async make(language) {
      try {
        const raw = await askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: 'You make vocabulary tests for a language-learning app.', prompt: wordPackPrompt(language), schema: SCHEMA, maxTokens: 6000, timeoutMs: TIMEOUT_MS });
        const out = WordPackSchema.safeParse(raw);
        return out.success && out.data.known ? { A: out.data.A, B: out.data.B, C: out.data.C } : null;
      } catch {
        return null;
      }
    },
  };
}

// No AI key (local runs): a typed language has no test, as before.
export const fixtureWordPackMaker: WordPackMaker = { make: async () => null };
