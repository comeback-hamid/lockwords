import type { KaiOnboardingReply, KaiOnboardingTurn, Plan } from '@/api/client';
import { withFile } from '@/i18n/app-language';

import type { LanguageChoice } from './store';

// Small rules of Kai's questions in the onboarding chat that are not screen code.
export type Answers = KaiOnboardingReply['answers'];
export type Option = NonNullable<KaiOnboardingReply['options']>[number];

// A short answer that skips a question ("no", "skip", "you choose").
const SKIP = /^(no|nope|none|skip|nothing|no date|i don'?t know|you choose( for me)?|-)[.!]?$/i;
export const isSkip = (text: string) => SKIP.test(text.trim());

// With the translation switch on a tap option shows only in the learner's own language; with it off, in the
// language they learn (docs/product.md 7.6). One line, never both.
export const optionLabel = (o: Option, translationOn: boolean) => (translationOn && o.translation ? o.translation : o.text);

// The language of the chat's own fixed texts (buttons, the hint under the options, "Making your plan" and its steps,
// the plan box and the plan pop-up): the learner's own language while the translation switch is on, the language
// they learn while it is off (docs/v2/round-2.md part 1: one line, never two). A language we have no texts for is English.
export function chatTextLanguage(translationOn: boolean, speaks: LanguageChoice | null, learning: LanguageChoice | null): string {
  const picked = translationOn ? speaks : learning;
  return withFile(picked ? (picked.code ?? picked.name) : null) ?? 'en';
}

// The plan with one line per text, by the switch: each deck has one name (its translation while the switch is on, when
// it has one) and the sentence is the one in that language. `sentenceIn` comes from servers since round 2.
export function planInOneLanguage(plan: Plan, translationOn: boolean): Plan {
  const sentence = plan.sentenceIn ? (translationOn && plan.sentenceIn.own ? plan.sentenceIn.own : plan.sentenceIn.learning) : plan.sentence;
  return { ...plan, sentence, decks: plan.decks.map((d) => ({ ...d, title: translationOn && d.titleTranslation?.trim() ? d.titleTranslation : d.title, titleTranslation: null })) };
}

// The server could not answer (no connection, the model is down): Kai asks its built-in questions, so the chat
// never stops: the job, the goal (always asked, round 2), what first. `asked` holds the built-in questions already
// asked, in order. The server's second question is always the goal question, so two answers mean it was asked.
export type BuiltIn = 'askJob' | 'askGoal' | 'askFirst';
const FIELD: Record<BuiltIn, 'occupation' | 'goal' | 'firstWords'> = { askJob: 'occupation', askGoal: 'goal', askFirst: 'firstWords' };
export function nextBuiltIn(turns: KaiOnboardingTurn[], asked: BuiltIn[]): BuiltIn | null {
  const answered = turns.filter((t) => t.from === 'user').length;
  if (answered === 0 && !asked.includes('askJob')) return 'askJob';
  if (answered < 2 && !asked.includes('askGoal')) return 'askGoal';
  if (!asked.includes('askFirst') && answered < 4) return 'askFirst';
  return null; // enough: make the plan
}
// The answer to a built-in question goes into the answers by hand (no model read it).
export function withBuiltInAnswer(answers: Answers, question: BuiltIn, text: string): Answers {
  return isSkip(text) ? answers : { ...answers, [FIELD[question]]: text.trim().slice(0, 300) };
}

// The learner's name as it is kept: no spaces around it, 40 letters at most (typed in the chat, or signed under the
// 2-minute promise).
export const NAME_MAX = 40;
export const cleanName = (text: string) => text.trim().slice(0, NAME_MAX);

// What goes to PUT /v1/profile/chat: only what the learner really said. No date = the field is left out.
export function chatBody(name: string, a: Answers) {
  return { ...(name ? { name } : {}), ...(a.occupation ? { occupation: a.occupation } : {}), ...(a.goal ? { goal: a.goal } : {}), ...(a.targetDate ? { targetDate: a.targetDate } : {}), ...(a.targetNote ? { targetNote: a.targetNote } : {}), ...(a.firstWords ? { firstWords: a.firstWords } : {}) };
}

// The plan is being made: read its status every second. Ends with the last status, or `failed` after too long
// or too many calls that did not get through.
export const PLAN_POLL_MS = 1000;
export const PLAN_WAIT_MS = 240_000; // about a minute with the real models; four is far too long
export const PLAN_MISSES = 5;
