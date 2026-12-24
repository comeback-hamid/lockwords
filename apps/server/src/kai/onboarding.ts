import { z } from 'zod';

import { languageName, promptLanguage } from '../llm/make-deck.js';
import { INFORMAL_YOU, SAFE_KAI } from '../llm/kai-voice.js';
import { nameRule } from '../llm/name.js';
import type { Learner } from '../plan/learner.js';
import { levelCode } from '../plan/template.js';
import { plainText } from './plain-text.js';

// The onboarding chat with Kai (docs/product.md 7.1 step 7, docs/v2/contract.md 8). After the name, Kai asks 2 to 4
// short questions and decides the number itself. The second one is always the goal question (round 2: what the learner
// wants to reach in the next 3 to 6 months). One turn = one model call: the app sends the questions and answers
// so far, Kai sends the next question, or says it is done and gives the answers it read (saved by the app with
// PUT /v1/profile/chat). Nothing is kept here.
export const MIN_QUESTIONS = 2;
export const MAX_QUESTIONS = 4;
const MAX_ANSWER_CHARS = 300; // the same limit as PUT /v1/profile/chat
const DATE_GOALS = ['exam']; // Hamid, 2026-12-23: a date is asked and kept only for an exam (before: also travel, moving and work)

export type OnboardingTurn = { from: 'kai' | 'user'; text: string };
// today: the learner's day (2026-12-02), so "in three weeks" becomes a date.
// dailyMinutes (b20-practice-minutes): the daily minimum the learner chose; left out by older callers (the prompt then names words a day).
export type OnboardingInput = { learner: Learner; turns: OnboardingTurn[]; today: string; dailyMinutes?: number };
// text: in the language being learned. translation: the same in the learner's own language (the translation switch).
export type OnboardingLine = { text: string; translation?: string };
// goal: the answer to the goal question, in short. The plan's sentence is written from it (src/plan/sentence.ts).
export type OnboardingAnswers = { occupation?: string; goal?: string; targetDate?: string; targetNote?: string; firstWords?: string };
export type OnboardingReply = { done: boolean; lines: OnboardingLine[]; options?: OnboardingLine[]; answers: OnboardingAnswers };
export type OnboardingKai = { next(input: OnboardingInput): Promise<unknown> }; // checked by checkTurn

const Line = z.object({ text: z.string().trim().min(1).max(200), translation: z.string().trim().max(300).nullish() });
const bare = z.string().transform((t) => plainText(t).trim()); // a button shows its text as it is: no ** marks
const Option = z.object({ text: bare.pipe(z.string().min(1).max(40)), translation: bare.pipe(z.string().max(60)).nullish() });
const text = z.string().nullish();
const Raw = z.object({
  lines: z.array(Line).max(3),
  options: z.array(Option).nullish(),
  done: z.boolean(),
  answers: z.object({ occupation: text, goal: text, targetDate: text, targetNote: text, firstWords: text }).nullish(),
});

const clean = (l: z.infer<typeof Line>): OnboardingLine => (l.translation && l.translation !== l.text ? { text: l.text, translation: l.translation } : { text: l.text });
const kept = (s: string | null | undefined) => s?.trim().slice(0, MAX_ANSWER_CHARS) || undefined;
// A real day, written 2027-01-20, today or later.
const day = (s: string | null | undefined, today: string) => {
  const d = s?.trim() ?? '';
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d && d >= today ? d : undefined;
};
const without = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

// A hello at the start of a line: "Hi", "Hello", "Hey", "Nice to meet you" and the same in the languages we teach
// most, then maybe the learner's name. A line that is only that is dropped; one with more keeps the rest.
const HELLO = String.raw`(?:hi|hello|hey|hiya|nice to meet you|great to meet you|welcome|hola|mucho gusto|encantad[oa]|bonjour|salut|enchanté|hallo|ciao|olá|oi|merhaba|привет|здравствуй(?:те)?|سلام|مرحبا|اهلا|أهلا|こんにちは|你好|안녕하세요)`;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function withoutHello<L extends { text: string; translation?: string | null }>(lines: L[], name: string | null | undefined): L[] {
  const who = name?.trim() ? String.raw`(?:[\s,]*\**${escape(name.trim())}\**)?` : '';
  const start = new RegExp(String.raw`^\s*${HELLO}${who}[\s,.!؟?¡¿]*(?:[\p{Extended_Pictographic}\u{FE0F}\u{200D}]\s*)*`, 'iu');
  const out: L[] = [];
  for (const l of lines) {
    const m = l.text.match(start);
    if (!m || (!/[\s,.!?؟]$/.test(m[0]) && m[0].length < l.text.length)) {
      out.push(l); // no hello, or a word that only starts like one ("Hiking")
      continue;
    }
    const rest = l.text.slice(m[0].length).trim();
    if (rest) out.push({ ...l, text: rest, translation: null });
  }
  return out;
}

export const answered = (turns: OnboardingTurn[]) => turns.filter((t) => t.from === 'user').length;

// The rules every answer must pass, whoever wrote it. Throws when it cannot be shown (the route answers 502).
export function checkTurn(input: OnboardingInput, raw: unknown): OnboardingReply {
  const r = Raw.parse(raw);
  const asked = answered(input.turns);
  const dated = DATE_GOALS.includes(input.learner.goal);
  const answers = without({
    occupation: kept(r.answers?.occupation),
    goal: kept(r.answers?.goal),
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
  // The app already said "Nice to meet you, NAME": Kai's first question says no hello again (batch 0, G28).
  const lines = asked === 0 && input.turns.length === 0 ? withoutHello(r.lines, input.learner.name) : r.lines;
  if (lines.length === 0) throw new Error('a question needs a line');
  // Tap answers only when there are 2 to 4 different ones.
  const seen = new Set<string>();
  const options = (r.options ?? []).filter((o) => !seen.has(o.text.toLowerCase()) && seen.add(o.text.toLowerCase())).map(clean);
  return { done: false, lines: lines.map(clean), ...(options.length >= 2 && options.length <= 4 ? { options } : {}), answers };
}

// --- the prompt ---

const GOAL: Record<string, string> = { travel: 'travel', work: 'work', move_abroad: 'moving abroad', family_friends: 'family and friends', brain: 'keeping the brain active', school: 'education (school or university)', exam: 'passing an exam', just_learn: 'learning a new language for its own sake', other: 'another reason' };
const EXAM: Record<string, string> = { ielts: 'IELTS', toefl: 'TOEFL', gre: 'GRE', cambridge: 'a Cambridge exam (FCE, CAE)', other: 'an exam' };

export const ONBOARDING_SYSTEM = `You are Kai, the small friendly tutor of Lockwords, a vocabulary app. You speak as yourself (I, me). A new learner just told you their name. You now ask them ${MIN_QUESTIONS} to ${MAX_QUESTIONS} short questions, one per turn, so the app can make a personal plan for their next 1,000 words. You decide how many: stop as soon as you know enough.

What you may ask about, in this order, each at most once:
1. Their job, or what they study. Always your first question. An open question: no options.
2. Their goal: what they want to reach with the language in the next 3 to 6 months. Always your second question, for every learner. Ask it in your own words for this learner (use their job and why they learn). Give 2 or 3 options that fit this learner, plus they can type. Do not ask for a date in this question.
3. A date they must be ready for. Only when the task below says you may (they learn for an exam) and they gave no date yet. For any other goal never ask when, how soon or by what day, also when they speak of a trip, a move or an interview. Never push for a date: if they give none, or say they have none, accept it and move on.
4. What they want to learn first. Last question. Give 2 to 4 options that fit their goal and their level, plus they can type.

Rules:
- ${INFORMAL_YOU}
- ${SAFE_KAI}
- Never ask for the learner's level and never talk about their level, their test or how many words they know.
- Do not ask about anything you already know from "What we know".
- Options only when most people would pick one of them. Each option is 1 to 4 words, written as the learner would say it. Open questions have an empty list.
- A short answer like "no", "skip", "I don't know" or "you choose" skips the question: accept it kindly and move on. Never ask the same thing twice.
- If they ask you something or say something else, answer in one short line, then ask your next question.
- Never greet: no "hi", "hello" or "nice to meet you", and do not start with their name. The app already said hello and their name.
- Your style: 1 or 2 short lines per turn, as separate chat bubbles. The first line reacts to what they just said (when they said something), the last line is the question. One emoji per line at most. Put ** around the one or two key words of a line. Each line under 90 characters.
- When you have enough, set "done" to true and write one short closing line that reacts to their last answer (do not say the plan is ready; the app says what comes next). No question, no options.
- "answers" is what you know so far from their answers, in their own words, short: "occupation" (job or field of study), "goal" (what they want to reach in the next 3 to 6 months, at most 12 words, without the date; empty when they skipped the goal question), "targetDate" (the date as YYYY-MM-DD; work it out from today's date when they say "in three weeks" or "20 January"; empty when there is none), "targetNote" (what the date is for: the exam), "firstWords" (what they want to learn first; empty when they let you choose). Use an empty string for what you do not know. Fill it on every turn.`;

export function onboardingPrompt(input: OnboardingInput): { system: string; prompt: string } {
  const l = input.learner;
  const language = promptLanguage(l.learningLanguage), native = promptLanguage(l.nativeLanguage);
  const goal = l.goal === 'other' && l.goalOther ? `another reason, in their words: "${l.goalOther}"` : l.goal === 'exam' ? `passing an exam: ${EXAM[l.exam ?? 'other'] ?? 'an exam'}` : (GOAL[l.goal] ?? l.goal);
  const asked = answered(input.turns);
  const dated = DATE_GOALS.includes(l.goal);
  const talk = input.turns.length ? input.turns.map((t) => `${t.from === 'kai' ? 'Kai' : 'Learner'}: ${t.text}`).join('\n') : '(nothing yet: you only said "Nice to meet you" to them)';
  return {
    system: ONBOARDING_SYSTEM,
    prompt: `What we know:
- Name: ${l.name?.trim() || 'not given'}.${l.name?.trim() ? ` ${nameRule(l.name)}` : ''}
- They learn ${language}. Their own language is ${native}.
- Why they learn: ${goal}.
- Their level (for your wording and your options only, never say it): ${levelCode(l).toUpperCase()}.
- ${input.dailyMinutes ? `They promised to practice at least ${input.dailyMinutes} minutes a day.` : `They want ${l.wordsPerDay} new words a day.`}
- Today is ${input.today}.

Your task now:
- ${dated ? 'You may ask for the day of their exam, after the goal question, when they gave none.' : 'Do not ask for a date.'}
- Questions answered so far: ${asked}. ${asked === 0 ? 'Ask question 1 now: their job, or what they study.' : asked === 1 ? 'Ask the goal question now (question 2): what they want to reach in the next 3 to 6 months.' : asked >= MAX_QUESTIONS - 1 ? 'The next one is your last.' : 'Stop now if you know enough.'}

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
const DATE = /\s*\b(on|by|before)?\s*\d{4}-\d{2}-\d{2}/;
const REACH: Record<string, string[]> = {
  work: ['A job interview', 'Speak up in meetings', 'A better job'],
  travel: ['A trip', 'Talk to people there', 'Read signs and menus'],
  move_abroad: ['Live there with ease', 'Find a job there', 'Make friends'],
  exam: ['Pass my exam', 'A high score', 'Study abroad'],
  school: ['Better marks', 'Follow my classes', 'Talk in class'],
  family_friends: ['Talk with my family', 'Chat with friends', 'Understand them better'],
};
const FIRST: Record<string, string[]> = {
  work: ['Words for my interview', 'Talking in meetings', 'Small talk with my team'],
  travel: ['At the airport', 'Eating out', 'Asking the way'],
  move_abroad: ['Renting a home', 'At the bank', 'Meeting neighbours'],
  exam: ['Words for writing', 'Words for speaking', 'Academic words'],
};
const line = (text: string) => ({ text, translation: text.replaceAll('**', '') }); // the stand-in speaks English in every language

// Job, then the goal question (always), then "what first" for the goals in FIRST. A date is read from
// the goal answer when the learner typed one ("A job interview on 2027-01-20"); the stand-in never asks for one.
export const fixtureOnboardingKai: OnboardingKai = {
  next: async ({ learner, turns }) => {
    const mine = turns.filter((t) => t.from === 'user').map((t) => t.text);
    const dated = DATE_GOALS.includes(learner.goal);
    const [job, reach, first] = mine;
    const goal = said(reach?.replace(DATE, ''));
    const answers = { occupation: said(job), goal, targetDate: reach?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? '', targetNote: dated ? goal : '', firstWords: said(first) };
    const ask = (lines: string[], options: string[] = []) => ({ done: false, lines: lines.map(line), options: options.map(line), answers });
    if (mine.length === 0) return ask([`You learn ${languageName(learner.learningLanguage)} for **${GOAL[learner.goal] ?? 'you'}**.`, 'What do you **do**? 💼']);
    if (mine.length === 1) return ask(['Got it! ✏️', 'What do you want to reach in the next **3 to 6 months**? 🎯'], REACH[learner.goal] ?? ['Read with ease', 'Talk with ease', 'Know more words']);
    if (FIRST[learner.goal] && mine.length === 2) return ask(['Last question: what do you want to learn **first**? 🌱'], [...FIRST[learner.goal]!, 'You choose for me']);
    return { done: true, lines: [], options: [], answers };
  },
};
