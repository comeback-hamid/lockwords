import { z } from 'zod';

import { languageName } from '../llm/make-deck.js';
import type { Learner } from '../plan/learner.js';
import { levelCode } from '../plan/template.js';

// The onboarding chat with Kai (docs/product.md 7.1 step 7, docs/v2/contract.md 8). After the name, Kai asks 2 to 4
// short questions and decides the number itself. One turn = one model call: the app sends the questions and answers
// so far, Kai sends the next question, or says it is done and gives the answers it read (saved by the app with
// PUT /v1/profile/chat). Nothing is kept here.
export const MIN_QUESTIONS = 2;
export const MAX_QUESTIONS = 4;
const MAX_ANSWER_CHARS = 300; // the same limit as PUT /v1/profile/chat
const DATE_GOALS = ['exam', 'travel', 'move_abroad', 'work'];

export type OnboardingTurn = { from: 'kai' | 'user'; text: string };
// today: the learner's day (2026-12-02), so "in three weeks" becomes a date.
export type OnboardingInput = { learner: Learner; turns: OnboardingTurn[]; today: string };
// text: in the language being learned. translation: the same in the learner's own language (the translation switch).
export type OnboardingLine = { text: string; translation?: string };
export type OnboardingAnswers = { occupation?: string; targetDate?: string; targetNote?: string; firstWords?: string };
export type OnboardingReply = { done: boolean; lines: OnboardingLine[]; options?: OnboardingLine[]; answers: OnboardingAnswers };
export type OnboardingKai = { next(input: OnboardingInput): Promise<unknown> }; // checked by checkTurn

const Line = z.object({ text: z.string().trim().min(1).max(200), translation: z.string().trim().max(300).nullish() });
const Option = z.object({ text: z.string().trim().min(1).max(40), translation: z.string().trim().max(60).nullish() });
const text = z.string().nullish();
const Raw = z.object({
  lines: z.array(Line).max(3),
  options: z.array(Option).nullish(),
  done: z.boolean(),
  answers: z.object({ occupation: text, targetDate: text, targetNote: text, firstWords: text }).nullish(),
});

const clean = (l: z.infer<typeof Line>): OnboardingLine => (l.translation && l.translation !== l.text ? { text: l.text, translation: l.translation } : { text: l.text });
const kept = (s: string | null | undefined) => s?.trim().slice(0, MAX_ANSWER_CHARS) || undefined;
// A real day, written 2027-01-20, today or later.
const day = (s: string | null | undefined, today: string) => {
  const d = s?.trim() ?? '';
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d && d >= today ? d : undefined;
};
const without = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export const answered = (turns: OnboardingTurn[]) => turns.filter((t) => t.from === 'user').length;

// The rules every answer must pass, whoever wrote it. Throws when it cannot be shown (the route answers 502).
export function checkTurn(input: OnboardingInput, raw: unknown): OnboardingReply {
  const r = Raw.parse(raw);
  const asked = answered(input.turns);
  const dated = DATE_GOALS.includes(input.learner.goal);
  const answers = without({
    occupation: kept(r.answers?.occupation),
    targetDate: dated ? day(r.answers?.targetDate, input.today) : undefined,
    targetNote: dated ? kept(r.answers?.targetNote) : undefined,
    firstWords: kept(r.answers?.firstWords),
  });
  // Four answers are enough: a fifth question is never shown.
  if (asked >= MAX_QUESTIONS) return { done: true, lines: r.done ? r.lines.map(clean) : [], answers };
  if (r.done) {
    if (asked < MIN_QUESTIONS) throw new Error('Kai stopped before two questions');
    return { done: true, lines: r.lines.map(clean), answers };
  }
  if (r.lines.length === 0) throw new Error('a question needs a line');
  // Tap answers only when there are 2 to 4 different ones.
  const seen = new Set<string>();
  const options = (r.options ?? []).filter((o) => !seen.has(o.text.toLowerCase()) && seen.add(o.text.toLowerCase())).map(clean);
  return { done: false, lines: r.lines.map(clean), ...(options.length >= 2 && options.length <= 4 ? { options } : {}), answers };
}

// --- the prompt ---

const GOAL: Record<string, string> = { travel: 'travel', work: 'work', move_abroad: 'moving abroad', family_friends: 'family and friends', brain: 'keeping the brain active', school: 'school', exam: 'passing an exam', other: 'another reason' };
const EXAM: Record<string, string> = { ielts: 'IELTS', toefl: 'TOEFL', gre: 'GRE', cambridge: 'a Cambridge exam (FCE, CAE)', other: 'an exam' };

export const ONBOARDING_SYSTEM = `You are Kai, the small friendly tutor of Lockwords, a vocabulary app. You speak as yourself (I, me). A new learner just told you their name. You now ask them ${MIN_QUESTIONS} to ${MAX_QUESTIONS} short questions, one per turn, so the app can make a personal plan for their next 1,000 words. You decide how many: stop as soon as you know enough.

What you may ask about, in this order, each at most once:
1. Their job, or what they study. An open question: no options.
2. A date they must be ready for, and what they want to be by then. Only when the task below says you may.
3. What they want to learn first. Last question. Give 2 to 4 options that fit their goal and their level, plus they can type.

Rules:
- Never ask for the learner's level and never talk about their level, their test or how many words they know.
- Do not ask about anything you already know from "What we know".
- Options only when most people would pick one of them. Each option is 1 to 4 words, written as the learner would say it. Open questions have an empty list.
- A short answer like "no", "skip", "I don't know" or "you choose" skips the question: accept it kindly and move on. Never ask the same thing twice.
- If they ask you something or say something else, answer in one short line, then ask your next question.
- Your style: 1 or 2 short lines per turn, as separate chat bubbles. The first line reacts to what they just said (when they said something), the last line is the question. One emoji per line at most. Put ** around the one or two key words of a line. Each line under 90 characters.
- When you have enough, set "done" to true and write one short closing line that reacts to their last answer (do not say the plan is ready; the app says what comes next). No question, no options.
- "answers" is what you know so far from their answers, in their own words, short: "occupation" (job or field of study), "targetDate" (the date as YYYY-MM-DD; work it out from today's date when they say "in three weeks" or "20 January"; empty when there is none), "targetNote" (what they want to be or do by then), "firstWords" (what they want to learn first; empty when they let you choose). Use an empty string for what you do not know. Fill it on every turn.`;

export function onboardingPrompt(input: OnboardingInput): { system: string; prompt: string } {
  const l = input.learner;
  const language = languageName(l.learningLanguage), native = languageName(l.nativeLanguage);
  const goal = l.goal === 'other' && l.goalOther ? `another reason, in their words: "${l.goalOther}"` : l.goal === 'exam' ? `passing an exam: ${EXAM[l.exam ?? 'other'] ?? 'an exam'}` : (GOAL[l.goal] ?? l.goal);
  const asked = answered(input.turns);
  const dated = DATE_GOALS.includes(l.goal);
  const talk = input.turns.length ? input.turns.map((t) => `${t.from === 'kai' ? 'Kai' : 'Learner'}: ${t.text}`).join('\n') : '(nothing yet: you only said "Nice to meet you" to them)';
  return {
    system: ONBOARDING_SYSTEM,
    prompt: `What we know:
- Name: ${l.name?.trim() || 'not given'}.
- They learn ${language}. Their own language is ${native}.
- Why they learn: ${goal}.
- Their level (for your wording and your options only, never say it): ${levelCode(l).toUpperCase()}.
- They want ${l.wordsPerDay} new words a day.
- Today is ${input.today}.

Your task now:
- ${dated ? 'You may ask for a date they must be ready for (an exam day, a trip, a move, an interview) and what they want to be by then.' : 'Do not ask for a date: this goal has none.'}
- Questions answered so far: ${asked}. ${asked >= MAX_QUESTIONS - 1 ? 'The next one is your last.' : asked < MIN_QUESTIONS ? `Ask at least ${MIN_QUESTIONS} in all.` : 'Stop now if you know enough.'}

Languages:
- Write every "text" in ${language}, in simple words a ${levelCode(l).toUpperCase()} learner can read.
- ${native === language ? 'Leave every "translation" empty.' : `Write every "translation" in ${native}: the same line or option in natural ${native}, plain text without **.`}

The chat so far:
${talk}

Answer with JSON only.`,
  };
}

// --- the stand-in: local runs and tests, no model ---

const SKIP = /^(no|nope|none|skip|no date|nothing|i don'?t know|you choose( for me)?|-)[.!]?$/i;
const said = (s: string | undefined) => (s && !SKIP.test(s.trim()) ? s.trim() : '');
const FIRST: Record<string, string[]> = {
  work: ['Words for my interview', 'Talking in meetings', 'Small talk with my team'],
  travel: ['At the airport', 'Eating out', 'Asking the way'],
  move_abroad: ['Renting a home', 'At the bank', 'Meeting neighbours'],
  exam: ['Words for writing', 'Words for speaking', 'Academic words'],
  school: ['Words for class', 'Talking to classmates', 'Homework words'],
  family_friends: ['Family words', 'Feelings', 'Small talk'],
};
const line = (text: string) => ({ text, translation: text.replaceAll('**', '') }); // the stand-in speaks English in every language

export const fixtureOnboardingKai: OnboardingKai = {
  next: async ({ learner, turns }) => {
    const mine = turns.filter((t) => t.from === 'user').map((t) => t.text);
    const dated = DATE_GOALS.includes(learner.goal);
    const [job, second, third] = mine;
    const date = dated ? second : undefined;
    const first = dated ? third : second;
    const answers = { occupation: said(job), targetDate: date?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? '', targetNote: said(date), firstWords: said(first) };
    const ask = (lines: string[], options: string[] = []) => ({ done: false, lines: lines.map(line), options: options.map(line), answers });
    if (mine.length === 0) return ask([`You learn ${languageName(learner.learningLanguage)} for **${GOAL[learner.goal] ?? 'you'}**.`, 'What do you **do**? 💼']);
    if (dated && mine.length === 1) return ask(['Got it! ✏️', 'Is there a **date** you need to be ready for? 📅'], ['A job interview', 'A trip', 'No date']);
    if (mine.length === (dated ? 2 : 1)) return ask(['Last question: what do you want to learn **first**? 🌱'], [...(FIRST[learner.goal] ?? ['Everyday words', 'Small talk', 'Feelings']), 'You choose for me']);
    return { done: true, lines: [], options: [], answers };
  },
};
