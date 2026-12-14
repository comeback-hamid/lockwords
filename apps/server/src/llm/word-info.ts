import { z } from '@hono/zod-openapi';

import { askJson, list, obj, str, STRONG_MODEL, type Fetch } from '../plan/model.js';
import { promptLanguage } from './make-deck.js';

// The word info line on the back of a card (Hamid, 2026-12-14; docs/product.md 7.2 "The word info line"):
// "noun · everyday · B1". The server keeps and sends CODES from the small fixed sets below; the words the learner
// reads are app texts (`wordInfo.*` in the app's language files), so they are translated by our own pipeline, never by
// the model per word. The level code (A1 … C2) is shown as it is.
// At most 3 parts: part of speech · register · level. A special fact (`note`) takes the place of the register, never
// a fourth part. A multi-word item is a "phrase".
export const POS = ['noun', 'verb', 'adjective', 'adverb', 'phrase', 'pronoun', 'preposition', 'conjunction', 'determiner', 'interjection', 'number'] as const;
export const REGISTER = ['everyday', 'formal', 'casual', 'rude'] as const;
export const NOTE = ['irregular', 'uncountable', 'irregular_plural', 'uk', 'us'] as const;
export const LEVEL = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

// What a card keeps (`cards.info`) and what the app gets (`info` on a card). Every part but `pos` can be missing.
export type WordInfo = { pos: string; register?: string; note?: string; level?: string };
// The word info line on the back of a card as the app gets it: codes, never words. The app has
// the words in its own language files and shows "noun · everyday · B1". At most 3 parts: `note` (a special fact:
// irregular, uncountable, irregular_plural, uk, us) comes in place of `register`, never with it. `level` is A1 … C2.
// Left out for a card with no info (a word made before): the app then shows no line. A code the app does not know is skipped.
export const WordInfoSchema = z
  .object({ pos: z.string(), register: z.string().optional(), note: z.string().optional(), level: z.string().optional() })
  .openapi('WordInfo');
export type RawInfo = { word?: unknown; pos?: unknown; register?: unknown; note?: unknown; level?: unknown };

const code = (x: unknown) => (typeof x === 'string' ? x.trim().toLowerCase().replace(/[\s-]+/g, '_') : '');
const oneOf = (set: readonly string[], x: unknown) => (set.includes(code(x)) ? code(x) : undefined);

// A multi-word item is a phrase. An article, the "to" of a verb or a reflexive pronoun in front is not a second word
// ("la propina" is a noun, "to arrive" a verb, "sich freuen" a verb). A script written with no spaces cannot be read
// this way: there the model's own answer stays.
const FRONT = /^(?:(?:the|an?|to|el|la|los|las|unos?|unas?|le|les|une?|des|der|die|das|eine?|il|lo|gli|uno|os?|as?|um|uma|sich|se|si)\s+|[ls]['’])/i;
export const isPhrase = (word: string) => /\s/.test(word.trim().replace(FRONT, '').trim());

// Never trust the model's shape: a part that is not one of our codes is left out, and with no part of speech there is
// no info at all (the app then shows no line).
export function readInfo(raw: RawInfo | null | undefined, word: string): WordInfo | null {
  if (!raw) return null;
  const said = oneOf(POS, raw.pos), register = oneOf(REGISTER, raw.register), note = oneOf(NOTE, raw.note);
  const level = typeof raw.level === 'string' && (LEVEL as readonly string[]).includes(raw.level.trim().toUpperCase()) ? raw.level.trim().toUpperCase() : undefined;
  // A writer that gave nothing at all (an older writer) gives no info, for a phrase too.
  const pos = isPhrase(word) && (said || register || note || level) ? 'phrase' : said;
  if (!pos) return null;
  return { pos, ...(register ? { register } : {}), ...(note ? { note } : {}), ...(level ? { level } : {}) };
}

// What the app gets: at most 3 parts. A special fact takes the place of the register. One exception: "rude" stays,
// because a learner must know it before they use the word.
export function infoOut(info: WordInfo | null | undefined): WordInfo | undefined {
  if (!info || !info.pos) return undefined;
  const second = info.note && info.register !== 'rude' ? { note: info.note } : info.register ? { register: info.register } : {};
  return { pos: info.pos, ...second, ...(info.level ? { level: info.level } : {}) };
}

// The lines of a prompt that ask for the info of each item. Used by the card writer (src/plan/card-content.ts) and by
// the prompt below, so both ask in the same words.
export const INFO_FIELDS = `- pos: the part of speech of the item in this sense, one of: ${POS.join(', ')}. An item of more than one word is "phrase" (an article or the "to" of a verb does not count as a word).
- register: how the item is used, one of: everyday (the usual case), formal, casual (slang, talk between friends), rude (swearing, an insult).
- level: the CEFR level at which a learner of the language usually learns this item in this sense: A1, A2, B1, B2, C1 or C2.
- note: one special fact a learner must know, or "" when there is none (the usual case). One of: irregular (a verb with irregular forms, or an irregular adjective or adverb), uncountable (a noun with no plural, like "advice"), irregular_plural (a noun like "child"), uk (used in British English only), us (used in American English only).`;
export const INFO_SCHEMA = { pos: str, register: str, level: str, note: str };

export type InfoWord = { word: string; example?: string | null };
export type WordInfoMaker = { info(language: string, words: InfoWord[]): Promise<RawInfo[]> };

export const INFO_SYSTEM = 'You are a careful dictionary editor. You label words for language learners with a few fixed codes. You never invent a code.';
export function infoPrompt(language: string, words: InfoWord[]): string {
  return `These ${words.length} items are ${promptLanguage(language)} words and phrases from a learner's flashcards. Each has an example sentence that shows its sense.
${words.map((w, i) => `${i + 1}. ${w.word}${w.example ? ` | ${w.example}` : ''}`).join('\n')}

For each item, in the same order:
- word: the item exactly as given.
${INFO_FIELDS}`;
}

const SCHEMA = obj({ items: list(obj({ word: str, ...INFO_SCHEMA })) });
const Answer = z.object({ items: z.array(z.record(z.string(), z.unknown())) });

export function claudeWordInfoMaker(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): WordInfoMaker {
  return {
    async info(language, words) {
      const raw = await askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: INFO_SYSTEM, prompt: infoPrompt(language, words), schema: SCHEMA, maxTokens: 6000, timeoutMs: 60_000, effort: 'low' });
      return Answer.parse(raw).items as RawInfo[];
    },
  };
}

// The stand-in for tests and local runs with no key: every single word is an everyday B1 noun.
export const FIXTURE_INFO = { pos: 'noun', register: 'everyday', level: 'B1', note: '' };
export const fixtureWordInfoMaker: WordInfoMaker = { info: async (_language, words) => words.map((w) => ({ word: w.word, ...FIXTURE_INFO })) };

// Which answer belongs to which word: by the word, or by the place when the count is right.
const key = (x: unknown) => (typeof x === 'string' ? x.trim().toLocaleLowerCase() : '');
export function infoFor(raw: RawInfo[], words: { word: string }[], at: number): RawInfo | undefined {
  return raw.find((r) => key(r?.word) && key(r.word) === key(words[at]!.word)) ?? (raw.length === words.length ? raw[at] : undefined);
}

// Filling the info of cards that have none: words made before 2026-12-14, and the words a maker without the info
// fields wrote (a deck made with Kai, a word added in the chat). Used by the heal on a round read
// (src/review/word-info.ts) and by scripts/word-info-backfill.ts. One model call per language and 40 words.
export const INFO_BATCH = 40;
export type InfoTodo = { id: string; word: string; example: string; language: string };
export async function makeInfo(maker: WordInfoMaker, todo: InfoTodo[]): Promise<{ id: string; info: WordInfo }[]> {
  const out: { id: string; info: WordInfo }[] = [];
  const byLanguage = new Map<string, InfoTodo[]>();
  for (const t of todo) byLanguage.set(t.language, [...(byLanguage.get(t.language) ?? []), t]);
  for (const [language, rows] of byLanguage) {
    for (let from = 0; from < rows.length; from += INFO_BATCH) {
      const part = rows.slice(from, from + INFO_BATCH);
      let raw: RawInfo[];
      try {
        raw = await maker.info(language, part.map((r) => ({ word: r.word, example: r.example })));
      } catch (error) {
        console.warn(`word info failed for ${part.length} ${language} words: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      part.forEach((r, at) => {
        const info = readInfo(infoFor(raw, part, at), r.word);
        if (info) out.push({ id: r.id, info });
      });
    }
  }
  return out;
}
