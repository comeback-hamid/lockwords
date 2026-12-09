import { z } from 'zod';

import { askJson, list, obj, str, STRONG_MODEL, type Fetch } from '../plan/model.js';
import { promptLanguage } from './make-deck.js';
import { INFORMAL_YOU } from './kai-voice.js';

// AI task: the plan's texts in the learner's own language (docs/product.md 7.6): the sentence on the plan band and the
// name of every deck. One cheap call for all of them. A beginner cannot read "Ready for Istanbul in March 2027." or
// "At the airport" in the language they are only starting to learn.
export type PlanTextsInput = { learningLanguage: string; nativeLanguage: string; sentence: string | null; titles: string[] };
export type PlanTexts = { translate(input: PlanTextsInput): Promise<unknown> }; // checked by checkTexts

const AnswerSchema = z.object({ sentence: z.string().nullish(), titles: z.array(z.string()) });
const MAX_CHARS = 240;
const tidy = (text: string | null | undefined) => text?.trim().slice(0, MAX_CHARS) || null;

// One name per title, in the same order, or the answer is refused: a name under the wrong deck is worse than none.
export function checkTexts(input: PlanTextsInput, raw: unknown): { sentence: string | null; titles: (string | null)[] } {
  const answer = AnswerSchema.parse(raw);
  if (answer.titles.length !== input.titles.length) throw new Error('wrong number of titles');
  return { sentence: input.sentence ? tidy(answer.sentence) : null, titles: answer.titles.map(tidy) };
}

export const TEXTS_SYSTEM = 'You translate short texts of a language-learning app into the learner\'s own language. You write the way people really speak it: natural, short, friendly, never word for word. ' + INFORMAL_YOU;

export function textsPrompt(input: PlanTextsInput): string {
  const language = promptLanguage(input.learningLanguage), native = promptLanguage(input.nativeLanguage);
  return `A learner who speaks ${native} is learning ${language}. Their vocabulary plan is a list of decks. Translate into ${native}:
- "titles": the name of every deck, one translation per name, in the same order and the same number (${input.titles.length}). Short, like a deck name. A name that is a personal or place name stays as it is.
- "sentence": ${input.sentence ? `this sentence from the top of their plan: "${input.sentence}" Keep dates, numbers, level names (A2, B1) and names of places and exams.` : 'an empty text (there is no sentence).'}

The deck names:
${input.titles.map((title, i) => `${i + 1}. ${title}`).join('\n')}`;
}

const SCHEMA = obj({ sentence: str, titles: list(str) });

export function claudePlanTexts(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): PlanTexts {
  return { translate: (input) => askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: TEXTS_SYSTEM, prompt: textsPrompt(input), schema: SCHEMA, maxTokens: 4000, timeoutMs: 60_000 }) };
}

// The stand-in for tests and local runs with no key.
export const fixturePlanTexts: PlanTexts = {
  translate: async ({ nativeLanguage, sentence, titles }) => ({ sentence: sentence ? `[${nativeLanguage}] ${sentence}` : '', titles: titles.map((title) => `[${nativeLanguage}] ${title}`) }),
};
