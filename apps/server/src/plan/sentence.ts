import { z } from 'zod';

import { promptLanguage } from '../llm/make-deck.js';
import { logFailure } from '../log.js';
import { fallbackSentence, type Learner } from './learner.js';
import { askJson, obj, str, STRONG_MODEL, type Fetch } from './model.js';
import type { LevelCode } from './template.js';

// The sentence on the plan band, under the progress bar (docs/product.md 5, docs/v2/round-2.md part 8). It is written
// from the learner's goal answer in the onboarding chat, the goal picked before the chat, the level and the date.
// It never uses what the learner wants to learn first: that only shapes the first decks, and it is not their whole
// goal (Hamid, 2026-12-03). So the writer gets its own small input, made here, with nothing else of the learner in it.
export type SentenceInput = {
  learningLanguage: string;
  nativeLanguage: string;
  from: LevelCode;
  to: LevelCode;
  pickedGoal: string; // the goal picked before the chat, in plain English
  goalAnswer: string | null; // their words; null = not asked (an app build before round 2) or skipped
  date: string | null; // YYYY-MM-DD; null = the learner gave none, so the sentence has none
  dateFor: string | null; // what the date is for ("IELTS exam")
};
export type PlanSentenceWriter = { write(input: SentenceInput): Promise<unknown> }; // checked by checkSentence

const GOAL: Record<string, string> = { travel: 'travel', work: 'work', move_abroad: 'moving abroad', family_friends: 'talking with family and friends', brain: 'keeping the brain sharp', school: 'education (school or university)', exam: 'passing an exam', just_learn: 'learning a new language for its own sake', other: 'their own reason' };
const EXAM: Record<string, string> = { ielts: 'IELTS', toefl: 'TOEFL', gre: 'GRE', cambridge: 'a Cambridge exam' };
const realDay = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00Z`).getTime()) ? s : null);
const longDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function sentenceInput(l: Learner, from: LevelCode, to: LevelCode): SentenceInput {
  const pickedGoal = l.goal === 'other' && l.goalOther?.trim() ? `their own reason: "${l.goalOther.trim()}"` : l.goal === 'exam' ? `passing an exam (${EXAM[l.exam ?? ''] ?? 'not named'})` : (GOAL[l.goal] ?? l.goal);
  const date = realDay(l.targetDate);
  return { learningLanguage: l.learningLanguage, nativeLanguage: l.nativeLanguage, from, to, pickedGoal, goalAnswer: l.goalAnswer?.trim() || null, date, dateFor: date ? l.targetNote?.trim() || null : null };
}

export const SENTENCE_SYSTEM = 'You write the one short line under the progress bar of a learner\'s vocabulary plan in a language-learning app. It names what this learner is working towards, in plain, warm words. You never invent facts about the learner.';

export function sentencePrompt(i: SentenceInput): { system: string; prompt: string } {
  const language = promptLanguage(i.learningLanguage), native = promptLanguage(i.nativeLanguage);
  return {
    system: SENTENCE_SYSTEM,
    prompt: `The learner:
- Learns ${language}. Own language: ${native}.
- Level now: ${i.from.toUpperCase()}. This plan takes them to ${i.to.toUpperCase()}.
- Why they learn (picked from a list): ${i.pickedGoal}.
- What they want to reach in the next 3 to 6 months, in their words: ${i.goalAnswer ? `"${i.goalAnswer}"` : 'not said'}.
- A date they must be ready for: ${i.date ? `${longDay(i.date)} (${i.date})${i.dateFor ? `, for: "${i.dateFor}"` : ''}` : 'none. They gave no date'}.

Write "sentence": one short sentence in ${language}, at most 8 words, said to the learner ("you", "your"), about what they will reach.
- Build it from what they want to reach. When they did not say, build it from why they learn and the level this plan takes them to.
- ${i.date ? 'They gave a date: you may name the day and the month (no year), like "Ready for your IELTS on 14 March."' : 'They gave no date: the sentence has no date, no month, no number of weeks or months, and no "soon". Do not use any number.'}
- Simple words a ${i.from.toUpperCase()} learner can read. No emoji, no quote marks, no name. End with a full stop.
- Examples of the kind of line: "Grow your English to C2." · "Ready for your IELTS on 14 March." · "Talk with clients without stress."
"sentenceTranslation": the same sentence in natural ${native}${native === language ? ' (the two languages are the same: send an empty text)' : ''}.`,
  };
}

const MAX_CHARS = 90;
const Answer = z.object({ sentence: z.string().trim().min(1).max(MAX_CHARS), sentenceTranslation: z.string().trim().max(200).nullish() });
const LEVELS = /\b[abc][12]\b/gi;

// The rules the sentence must pass, whoever wrote it. Throws when it cannot be shown.
export function checkSentence(input: SentenceInput, raw: unknown): { sentence: string; sentenceNative: string | null } {
  const answer = Answer.parse(raw);
  // No date from the learner = no date in the sentence. A level name (C2) is the only number such a sentence may have.
  if (!input.date && /\p{N}/u.test(answer.sentence.replace(LEVELS, ''))) throw new Error('a date or a number the learner never gave');
  const translation = answer.sentenceTranslation?.trim();
  return { sentence: answer.sentence, sentenceNative: translation && translation !== answer.sentence ? translation : null };
}

const TRIES = 2;
// Never throws and never costs the learner their plan: a writer that fails twice (or none at all) gives the built-in
// sentence, made from the picked goal, the date and the level.
export async function writeSentence(writer: PlanSentenceWriter | undefined, learner: Learner, from: LevelCode, to: LevelCode, userId = ''): Promise<{ sentence: string; sentenceNative: string | null }> {
  const input = sentenceInput(learner, from, to);
  for (let attempt = 0; writer && attempt < TRIES; attempt++) {
    try {
      const raw = await writer.write(input);
      if (raw === null) break; // the stand-in: the built-in sentence
      return checkSentence(input, raw);
    } catch (error) {
      logFailure('plan-sentence', userId, error);
    }
  }
  return { sentence: fallbackSentence(learner, to), sentenceNative: null };
}

const SCHEMA = obj({ sentence: str, sentenceTranslation: str });
// One short call to the strongest model, at the same time as the tailoring call, so the plan is not made any slower.
export function claudeSentenceWriter(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): PlanSentenceWriter {
  return {
    write: (input) => {
      const { system, prompt } = sentencePrompt(input);
      return askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system, prompt, schema: SCHEMA, maxTokens: 400, timeoutMs: 30_000, effort: 'low' });
    },
  };
}

// The stand-in for tests and local runs with no key: no sentence of its own, so the plan shows the built-in one.
export const fixtureSentenceWriter: PlanSentenceWriter = { write: async () => null };
