import { z } from 'zod';

import { deckSize } from '../plan/check.js';
import type { Learner } from '../plan/learner.js';
import { askJson, list, obj, str, STRONG_MODEL, type Fetch } from '../plan/model.js';
import { BANDS, ITEM_KINDS, ModelDeckSchema, type LevelCode, type SkeletonDeck, type Template } from '../plan/template.js';
import { promptLanguage } from './make-deck.js';
import { bandRule, CONTENT_RULES, mixText, scriptRule, sparesRule } from '../plan/content-rules.js';

// AI task: tailor a plan skeleton to one learner (docs/product.md 7.1 step 8, 7.7). One strong model call gets the
// template and the learner's answers and says what to change: a first deck made for this learner, the order of the
// other decks and decks to leave out. (The sentence on the plan band is not written here since round 2: this model
// reads what the learner wants to learn first, and the sentence must not come from that. See src/plan/sentence.ts.) The code applies it (`applyTailoring`) and
// checks the result (src/plan/check.ts). The model never sends the 1,000 words back: that would be slow and could lose words.
export type TailorInput = { learner: Learner; from: LevelCode; to: LevelCode; template: Template };
export type SkeletonInput = { learner: Learner; from: LevelCode; to: LevelCode };
export type PlanTailor = {
  tailor(input: TailorInput): Promise<unknown>; // checked by applyTailoring
  skeleton(input: SkeletonInput): Promise<unknown>; // no template for this language: { sentence, decks }
};

// A sentence that is too long is dropped (the plan gets the fallback sentence), never the whole answer.
const sentenceSchema = z.string().trim().min(1).max(140).nullish().catch(null);
const sentenceTranslationSchema = z.string().trim().max(240).nullish().catch(null);
const AnswerSchema = z.object({
  sentence: sentenceSchema,
  sentenceTranslation: sentenceTranslationSchema, // the sentence in the learner's own language
  firstDeck: ModelDeckSchema.nullish(),
  order: z.array(z.number()).nullish(), // deck numbers of the template (from 1), in the new order; a number left out = that deck is dropped
  titleTranslations: z.array(z.string()).nullish(), // one per deck of the new plan, in order
});
export const SkeletonAnswerSchema = z.object({ sentence: sentenceSchema, sentenceTranslation: sentenceTranslationSchema, decks: z.array(ModelDeckSchema).min(1) });

// The model may leave out a few decks ("no travel"), not most of the plan.
const MIN_KEPT = 0.7;

export function applyTailoring(template: Template, raw: unknown): { decks: SkeletonDeck[]; sentence: string | null; sentenceNative: string | null; personal: boolean } {
  const answer = AnswerSchema.parse(raw);
  const all = template.decks.map((_, i) => i);
  const asked = [...new Set((answer.order ?? []).map((n) => n - 1))].filter((i) => Number.isInteger(i) && i >= 0 && i < all.length);
  const order = asked.length >= all.length * MIN_KEPT ? asked : all;
  const decks: SkeletonDeck[] = [...(answer.firstDeck ? [answer.firstDeck] : []), ...order.map((i) => template.decks[i]!)];
  const translations = answer.titleTranslations?.length === decks.length ? answer.titleTranslations : null;
  return {
    decks: decks.map((d, i) => ({ ...d, titleTranslation: translations?.[i]?.trim() || d.titleTranslation || null })),
    sentence: answer.sentence ?? null,
    sentenceNative: (answer.sentence && answer.sentenceTranslation) || null,
    personal: !!answer.firstDeck,
  };
}

const GOAL: Record<string, string> = { travel: 'travel', work: 'work', move_abroad: 'moving abroad', family_friends: 'family and friends', brain: 'keeping the brain sharp', school: 'school', exam: 'passing an exam', other: 'other' };
export function learnerLines(l: Learner, from: LevelCode, to: LevelCode): string {
  const goal = l.goal === 'other' && l.goalOther ? `other (in their words: "${l.goalOther}")` : l.goal === 'exam' ? `passing an exam (${l.exam ?? 'not named'})` : (GOAL[l.goal] ?? l.goal);
  return [
    `Learning: ${promptLanguage(l.learningLanguage)}. Own language: ${promptLanguage(l.nativeLanguage)}.`,
    `Level now: ${from.toUpperCase()}${l.knownWords != null ? ` (a word test says they know about ${l.knownWords.toLocaleString('en-US')} of the 5,000 most common words)` : ''}. This plan takes them to ${to.toUpperCase()}.`,
    `Main goal: ${goal}.`,
    `What they want to reach in the next 3 to 6 months (their words): ${l.goalAnswer?.trim() ? `"${l.goalAnswer.trim()}"` : 'not said'}.`,
    `Job or field of study: ${l.occupation?.trim() || 'not said'}.`,
    `A date they must be ready for: ${l.targetDate?.trim() || 'none'}${l.targetNote?.trim() ? `. What they want to be by then: "${l.targetNote.trim()}"` : ''}.`,
    `What they want to learn first (their words): ${l.firstWords?.trim() ? `"${l.firstWords.trim()}"` : 'nothing asked'}.`,
  ].join('\n');
}

// Content test 2026-12-10 (decided for Hamid by the lead session): the learner's typed goal was never in the prompt,
// so "talk with my English neighbours" + "mother of two" gave decks about children, and "read The Economist and talk
// about politics" + "journalist" gave memory decks. What they typed leads the first 2 decks; the job comes after.
export const GOAL_FIRST = 'The first 2 decks follow what the learner typed, in their own words above: what they want to reach, what they want to learn first, what their date is for (for "talk with my neighbours": talking with neighbours; for "read The Economist and talk about politics": politics and news). Their job comes after: a deck for their job is the 3rd deck or later, unless they typed nothing else to build on.';

const deckRules = (from: LevelCode, language: string) => {
  const size = deckSize(from);
  const script = scriptRule(language);
  return `${script ? `${script} ` : ''}A deck has ${size.min} to ${size.max} items in ${language}. ${mixText(from, Math.round((size.min + size.max) / 2))} Keep the same shares for another size. Each item has "text" (as a dictionary shows it, at most 60 characters), "kind" (${ITEM_KINDS.join(', ')}; a phrasal verb is "phrasal_verb" and counts as a collocation) and ${bandRule(from)} A deck also has ${sparesRule(from)} "title": 2 to 5 words in ${language}. "situation": one line, when the learner needs these words.`;
};

export const TAILOR_SYSTEM =
  'You plan vocabulary for one learner of a language-learning app. You get a ready plan (a list of decks with their words) and what the learner told us. You change the plan so it fits this learner, and you change as little as needed. You are careful: every word you add is real, common and correctly spelled.\n\n' + CONTENT_RULES;

export function tailorPrompt({ learner, from, to, template }: TailorInput): string {
  const language = promptLanguage(learner.learningLanguage), native = promptLanguage(learner.nativeLanguage);
  const decks = template.decks.map((d, i) => `${i + 1}. ${d.title}${d.situation ? ` (${d.situation})` : ''}: ${d.items.map((item) => item.text).join('; ')}`).join('\n');
  return `The learner:
${learnerLines(learner, from, to)}

The ready plan, ${template.decks.length} decks in order:
${decks}

Tailor it:
${GOAL_FIRST}
- "firstDeck": the most personal deck, made for what this learner typed (what they want to reach or learn first), at their level. ${deckRules(from, language)} Do not repeat words that a later deck teaches unless they are the heart of this deck. If the learner asked for nothing and told us nothing to build on, set "firstDeck" to null: the plan is then used as it is.
- "order": the deck numbers of the ready plan in the best order for this learner (what they need soonest first). The first number is the deck that fits what they typed best, so the 2nd deck of the plan follows it too. Leave a number out only when that deck clearly does not fit this learner (for example they said they never travel). Keep at least ${Math.ceil(template.decks.length * MIN_KEPT)} decks.
- "titleTranslations": the title of every deck of the new plan in ${native}, in the new order (the first deck first when there is one).${native === language ? ' The two languages are the same: send an empty list.' : ''}`;
}

const DECK_SCHEMA = obj({ title: str, situation: str, items: list(obj({ text: str, kind: { type: 'string', enum: ITEM_KINDS }, band: { type: 'string', enum: BANDS } })), spares: list(obj({ text: str, kind: { type: 'string', enum: ITEM_KINDS } })) });
const TAILOR_SCHEMA = obj({ firstDeck: { anyOf: [DECK_SCHEMA, { type: 'null' }] }, order: list({ type: 'integer' }), titleTranslations: list(str) });

// No template (any learned language but English): the model makes the skeleton. First the deck names, then the words
// of a few decks per call, at the same time, so no single answer is very long.
const DECKS = 40;
const PER_CALL = 2;
const OUTLINE_SCHEMA = obj({ decks: list(obj({ title: str, situation: str })) });
const WORDS_SCHEMA = obj({ decks: list(obj({ items: DECK_SCHEMA.properties.items!, spares: DECK_SCHEMA.properties.spares! })) });
const OutlineSchema = z.object({ sentence: z.string().nullish(), sentenceTranslation: z.string().nullish(), decks: z.array(z.object({ title: z.string(), titleTranslation: z.string().nullish(), situation: z.string().nullish() })).min(4) });
const WordsSchema = z.object({ decks: z.array(z.object({ items: z.array(z.unknown()), spares: z.array(z.unknown()).nullish() })) });

// `openaiKey`: gpt-6.2-astra writes, the Claude model of each call is the backup (docs/content-recipe.md).
export function claudePlanTailor(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): PlanTailor {
  return {
    tailor: (input) => askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: TAILOR_SYSTEM, prompt: tailorPrompt(input), schema: TAILOR_SCHEMA, maxTokens: 8000, timeoutMs: 120_000, effort: 'low' }),
    async skeleton({ learner, from, to }) {
      const language = promptLanguage(learner.learningLanguage);
      const who = `The learner:\n${learnerLines(learner, from, to)}`;
      const outline = OutlineSchema.parse(
        await askJson({
          apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: TAILOR_SYSTEM, schema: OUTLINE_SCHEMA, maxTokens: 6000, timeoutMs: 120_000,
          prompt: `${who}\n\nPlan their next 1,000 words of ${language} as ${DECKS} decks, in the order they should learn them: the situations they need most for their goal, their job and their level. The first deck is the most personal one. ${GOAL_FIRST}\nFor each deck: "title" (2 to 5 words in ${language}) and "situation" (at most 8 words in English: when the learner needs these words).`,
        }),
      );
      const groups: (typeof outline.decks)[] = [];
      for (let at = 0; at < outline.decks.length; at += PER_CALL) groups.push(outline.decks.slice(at, at + PER_CALL));
      // A call that fails is tried once more alone: the outline and the other decks are kept (2026-12-08: one failed
      // call made the whole skeleton start again, about 40 s more).
      const twice = <T>(run: () => Promise<T>) => run().catch(run);
      const filled = await Promise.all(
        groups.map((group) => twice(async () => {
          const { decks } = WordsSchema.parse(
            await askJson({
              apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: TAILOR_SYSTEM, schema: WORDS_SCHEMA, maxTokens: 16000, timeoutMs: 150_000,
              prompt: `${who}\n\nTheir plan has these decks (all of them, so you know what the other decks teach):\n${outline.decks.map((d, i) => `${i + 1}. ${d.title}`).join('\n')}\n\nWrite the words of these ${group.length} decks only, in this order:\n${group.map((d) => `- ${d.title} (${d.situation ?? ''})`).join('\n')}\n${deckRules(from, language)} Leave "title" and "situation" out: send "items" and "spares" for each deck. Do not use a word that clearly belongs to another deck of the plan.`,
            }),
          );
          if (decks.length !== group.length) throw new Error('wrong number of decks');
          return group.map((d, i) => ({ ...d, ...decks[i]! }));
        })),
      );
      return { decks: filled.flat() };
    },
  };
}

// The stand-in for tests and local runs with no key. A first deck only when the learner asked for something.
// Words 16 to 19 of the first deck are 2 words ("word 16"): Spell it comes only for an item of 1 or 2 words (#350), so
// the local stack needs a few to show it (e2e review-come-back). No flow or test names these four.
const SHORT = new Set([16, 17, 18, 19]);
const made = (title: string, prefix: string, n: number, short = false): SkeletonDeck => ({
  title,
  situation: 'Made for you.',
  items: Array.from({ length: n }, (_, i) => ({ text: short && SHORT.has(i + 1) ? `word ${i + 1}` : `${prefix} ${i + 1}`, kind: 'word' as const, band: BANDS[i % 3]! })),
  spares: Array.from({ length: 5 }, (_, i) => ({ text: `${prefix} extra ${i + 1}`, kind: 'phrase' as const })),
});
export const fixturePlanTailor: PlanTailor = {
  tailor: async ({ learner, from, template }) => {
    // What they typed first; the job only when they typed nothing else (GOAL_FIRST).
    const asked = learner.goalAnswer?.trim() || learner.firstWords?.trim() || learner.targetNote?.trim() || learner.occupation?.trim();
    return {
      sentence: null,
      firstDeck: asked ? made(`For you: ${asked}`.slice(0, 60), 'my word', deckSize(from).min, true) : null,
      order: template.decks.map((_, i) => i + 1),
      titleTranslations: [],
    };
  },
  skeleton: async ({ from }) => ({ sentence: null, decks: Array.from({ length: 4 }, (_, d) => made(`Mazo ${d + 1}`, `palabra ${d + 1}`, deckSize(from).min)) }),
};
