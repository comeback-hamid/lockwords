import { z } from 'zod';

import type { ChangeSummary } from '../../llm/change-plan.js';
import type { KaiContext } from '../../llm/kai-chat.js';
import type { Ability } from './index.js';

// Kai's ability to change the learner's plan (V2, stream H; docs/product.md 7.2, Figma K5).
// Kai puts what the learner wants in "planChange". The server then starts the change in the background
// (src/kai/plan-change.ts). When it is done the app sends the "plan_changed" event and Kai says what changed, once,
// with a card (`planChanged` on the message) and two options: change something else, show my plan.

export const MAX_REQUEST_CHARS = 400;
export const PlanChangeSchema = z
  .string()
  .nullish()
  .transform((t) => t?.trim().slice(0, MAX_REQUEST_CHARS) || undefined);

// What Kai is told about the plan. null/undefined = the learner has no plan yet.
// goalWords: the plan's size as the Decks tab's band says it, exact ("Your next 547 words"; `goalWords` in src/plan/order.ts).
// limitReached: the learner asked for MAX_PLAN_CHANGES_PER_DAY changes in the last 24 hours (docs/product.md 7.7, Limits).
export type PlanFacts = { goalWords: number; decks: number; canChange: number; titles: string[]; working: boolean; limitReached?: boolean };
export const MAX_PLAN_CHANGES_PER_DAY = 10;
export type PlanEvent = { event: 'plan_changed'; changeId: string };
// The card under Kai's "I changed your plan" line: deck titles and counts.
export type PlanChangedCard = { state: 'done' | 'failed'; added: string[]; harder: number; changed: number; removed: string[] };
export const toCard = (state: 'done' | 'failed', s: ChangeSummary | null): PlanChangedCard => ({ state, added: s?.added ?? [], harder: s?.harder.length ?? 0, changed: s?.changed.length ?? 0, removed: s?.removed ?? [] });
// A tap option: its text in the learned language, in the learner's own language, and what a tap does besides sending it.
// kind (Kai chat step 1, part B): what a tap on the option is, for the server (src/kai/options.ts). Old lines have none.
export type Choice = { text: string; translation: string | null; action: 'show_plan' | null; kind?: string };

// The four things the chat offers when it opens (Figma K1), in this order.
export const MENU = ['Change my plan', 'Make my own deck', 'Add a word', 'Ask a question'] as const;
// The two options after a change (Figma K5). The second one closes the chat and shows the Decks tab.
export const AFTER_CHANGE = ['Change something else', 'Show my plan'] as const;

// The model's options with their texts in the learner's language, when it sent one for each.
export function toChoices(options: readonly string[], translations: readonly string[] | undefined, fixed?: readonly string[]): Choice[] {
  const texts = fixed && options.length !== fixed.length ? fixed : options;
  const own = texts === options && translations?.length === options.length ? translations : null;
  return texts.map((text, i) => ({ text, translation: own?.[i]?.trim() || null, action: null }));
}
export const afterChangeChoices = (options: readonly string[], translations: readonly string[] | undefined): Choice[] =>
  toChoices(options, translations, AFTER_CHANGE).map((c, i) => (i === 1 ? { ...c, action: 'show_plan' as const } : c));

const quoted = (items: readonly string[]) => items.map((t) => `"${t}"`).join(', ');

export const planAbility = {
  answer: { planChange: PlanChangeSchema },
  shape: `"planChange": string | null`,
  rules: (c: KaiContext) => {
    const L = c.learningLanguage;
    const N = c.nativeLanguage;
    return [
      ``,
      `The learner's plan (their next words, as a list of decks on the "Decks" tab; its size is in the facts below):`,
      `- You can change the plan when the learner asks: make it harder or easier, more of one kind of language (for example phrasal verbs), take a topic out, add decks about a topic. Only decks they have not started can change.`,
      `- To change it, set "planChange": one or two plain English sentences that say exactly what the learner wants, with their own details (for example "Make the plan harder. Add more phrasal verbs."). Then write 1 short line in ${L} that says you are changing the plan now and it takes about a minute. Give no options, no "decks", no "word", and leave "action" null.`,
      `- The server does the change after your answer. Never say it is done, and never list what changed: you do not know yet.`,
      `- If the learner only says they want to change the plan and not how, ask what they want to change in 1 short line, with 2 or 3 options (for example harder, easier, other topics). Leave "planChange" null until you know what they want. Never ask a second question.`,
      `- "Add decks about X" or "more X in my plan" is a plan change. "Make me a deck about X" is the learner's own deck (below): one deck card with Generate.`,
      `- In every other answer "planChange" is null.`,
      `- "optionTranslations": for every answer with options, the same options in ${N}, in the same order. Empty when there are no options. A translated option keeps a ${L} word it names in ${L} ("Make a sentence with three" keeps "three").`,
      `- Every entry of "optionTranslations" is written in ${N}. Never copy the ${L} option into it: "Use it in a sentence", "Another way to say it", "Another example" and "Quiz me" are commands to you, and the learner must read them in ${N}.`,
      `- An option that is itself ${L} to say or write (a sentence with the word, the word itself, an answer to your question in ${L}) is never translated: in "optionTranslations" its entry is null. Only an option that is a command or an answer to you ("Show me an example", "Skip this word", "Yes") is translated.`,
      `- "optionKinds": one entry for each option, in the same order. "say" = ${L} for the learner to say or write: a sentence, the start of a sentence, a sentence with a gap, a word, anything that helps them write their own sentence. "tell" = a command or an answer to you. A "say" option is never translated.`,
      `- Every option's text in "options" is in ${L}. Never put a ${N} sentence in "options".`,
    ];
  },
  facts: (c: KaiContext) => {
    const p = c.plan;
    if (!p) return [`The learner has no plan yet, so you cannot change it: "planChange" is always null.`];
    return [
      `Their plan: their next ${p.goalWords.toLocaleString('en-US')} words, in ${p.decks} decks. The app shows this number ("Your next ${p.goalWords.toLocaleString('en-US')} words"): when you say how big the plan is, say this number and no other. ${p.canChange} of the decks are not started and can change${p.titles.length ? `, for example ${quoted(p.titles)}` : ''}.`,
      ...(p.working ? [`You are changing their plan right now. Do not start another change ("planChange" null): tell them it is almost ready.`] : []),
      ...(p.limitReached && !p.working ? [`They changed their plan many times today. No more changes today ("planChange" null): say kindly that they can change it again tomorrow.`] : []),
      ...(p.canChange === 0 ? [`No deck can change now (all are started), so "planChange" is null: say so kindly.`] : []),
    ];
  },
  now: (c: KaiContext, lines: string[]) => {
    const changed = c.event?.planChanged;
    if (changed?.state === 'failed')
      return [
        '',
        `You tried to change the learner's plan as they asked, and it did not work this time. Their plan is as it was; nothing is lost.`,
        `Tell them so in 1 or 2 short lines, kindly and without drama, and ask them to tell you again what they want to change. Give no options. "planChange" is null.`,
      ];
    if (changed)
      return [
        '',
        `You changed the learner's plan as they asked. It is done now. What changed: ${[
          changed.added.length ? `new decks: ${quoted(changed.added)}` : null,
          changed.harder ? `${changed.harder} decks are one step harder` : null,
          changed.changed ? `${changed.changed} decks have other words` : null,
          changed.removed.length ? `removed: ${quoted(changed.removed)}` : null,
        ].filter(Boolean).join('; ')}. Decks they already started did not change.`,
        `The app shows a card with these changes under your first line. So write exactly 2 short lines: first that it is done and you changed their plan (with a ✅), then ask if they want to see it. Do not list the changes yourself.`,
        `Give exactly these two options, in this order, written in ${c.learningLanguage}: "${AFTER_CHANGE[0]}", "${AFTER_CHANGE[1]}". "planChange" is null.`,
      ];
    if (c.opening)
      return [
        ...lines,
        `Give exactly these four options, in this order, written in ${c.learningLanguage}: ${quoted(MENU)}. Put the same four in ${c.nativeLanguage} in "optionTranslations".`,
      ];
    return lines;
  },
} satisfies Ability;

// ---- The stand-in Kai (tests, and local runs with no key). Spanish, like the fixture deck. ----
const MENU_ES = ['Cambiar mi plan', 'Hacer mi propio mazo', 'Añadir una palabra', 'Hacer una pregunta'];
const asksHow = /^(cambiar mi plan|change my plan|cambiar otra cosa|change something else)[.!]?$/i;
const wantsChange = /too easy|harder|easier|m[aá]s dif[ií]cil|m[aá]s f[aá]cil|phrasal verbs|\bno \w+ decks|add decks|decks about|mazos sobre|sin mazos|otros temas/i;
export const fixtureMenu = { options: MENU_ES, optionTranslations: [...MENU] };
// The plan parts of the stand-in's answers, or null when the turn is not about the plan.
export function fixturePlan(c: KaiContext): unknown {
  const changed = c.event?.planChanged;
  if (changed?.state === 'failed') return { lines: [{ text: 'Esta vez no pude cambiar tu **plan** 😕 Sigue como estaba.', translation: 'I could not change your plan this time. It is as it was.' }, { text: 'Dime otra vez qué quieres **cambiar** 🙂', translation: 'Tell me again what you want to change.' }] };
  if (changed)
    return {
      lines: [{ text: '¡Listo! ✅ Cambié tu **plan**.', translation: 'Done! I changed your plan.' }, { text: '¿Quieres **verlo**? 👀', translation: 'Want to see it?' }],
      options: ['Cambiar otra cosa', 'Ver mi plan'],
      optionTranslations: [...AFTER_CHANGE],
    };
  const text = c.userText ?? '';
  if (asksHow.test(text.trim()))
    return { lines: [{ text: '¡Claro! 🙌 ¿Qué quieres **cambiar**?', translation: 'Sure! What do you want to change?' }], options: ['Más difícil', 'Más fácil', 'Otros temas'], optionTranslations: ['Harder', 'Easier', 'Other topics'] };
  if (wantsChange.test(text)) return { lines: [{ text: '¡Voy! ✨ Estoy cambiando tu **plan**… tarda un minuto.', translation: 'On it! I am changing your plan… it takes a minute.' }], planChange: text };
  return null;
}
