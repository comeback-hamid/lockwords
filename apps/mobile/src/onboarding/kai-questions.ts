import type { KaiOnboardingReply, KaiOnboardingTurn } from '@/api/client';

// Small rules of Kai's questions in the onboarding chat that are not screen code.
export type Answers = KaiOnboardingReply['answers'];
export type Option = NonNullable<KaiOnboardingReply['options']>[number];

// A short answer that skips a question ("no", "skip", "you choose").
const SKIP = /^(no|nope|none|skip|nothing|no date|i don'?t know|you choose( for me)?|-)[.!]?$/i;
export const isSkip = (text: string) => SKIP.test(text.trim());

// With the translation switch on a tap option shows only in the learner's own language; with it off, in the
// language they learn (docs/product.md 7.6). One line, never both.
export const optionLabel = (o: Option, translationOn: boolean) => (translationOn && o.translation ? o.translation : o.text);

// The server could not answer (no connection, the model is down): Kai asks its two built-in questions, so the chat
// never stops. `asked` holds the built-in questions already asked, in order.
export type BuiltIn = 'askJob' | 'askFirst';
const FIELD: Record<BuiltIn, 'occupation' | 'firstWords'> = { askJob: 'occupation', askFirst: 'firstWords' };
export function nextBuiltIn(turns: KaiOnboardingTurn[], asked: BuiltIn[]): BuiltIn | null {
  const answered = turns.filter((t) => t.from === 'user').length;
  if (answered === 0 && !asked.includes('askJob')) return 'askJob';
  if (!asked.includes('askFirst') && answered < 4) return 'askFirst';
  return null; // enough: make the plan
}
// The answer to a built-in question goes into the answers by hand (no model read it).
export function withBuiltInAnswer(answers: Answers, question: BuiltIn, text: string): Answers {
  return isSkip(text) ? answers : { ...answers, [FIELD[question]]: text.trim().slice(0, 300) };
}

// What goes to PUT /v1/profile/chat: only what the learner really said. No date = the field is left out.
export function chatBody(name: string, a: Answers) {
  return { ...(name ? { name } : {}), ...(a.occupation ? { occupation: a.occupation } : {}), ...(a.targetDate ? { targetDate: a.targetDate } : {}), ...(a.targetNote ? { targetNote: a.targetNote } : {}), ...(a.firstWords ? { firstWords: a.firstWords } : {}) };
}

// The plan is being made: read its status every second. Ends with the last status, or `failed` after too long
// or too many calls that did not get through.
export const PLAN_POLL_MS = 1000;
export const PLAN_WAIT_MS = 240_000; // about a minute with the real models; four is far too long
export const PLAN_MISSES = 5;
