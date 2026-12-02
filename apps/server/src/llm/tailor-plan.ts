import { z } from 'zod';

import { deckSize } from '../plan/check.js';
import type { Learner } from '../plan/learner.js';
import { askJson, FAST_MODEL, list, obj, str, STRONG_MODEL, type Fetch } from '../plan/model.js';
import { BANDS, ITEM_KINDS, ModelDeckSchema, type LevelCode, type SkeletonDeck, type Template } from '../plan/template.js';
import { languageName } from './make-deck.js';

// AI task: tailor a plan skeleton to one learner (docs/product.md 7.1 step 8, 7.7). One strong model call gets the
// template and the learner's answers and says what to change: a first deck made for this learner, the order of the
// other decks, decks to leave out, and the sentence on the plan band. The code applies it (`applyTailoring`) and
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
    `Learning: ${languageName(l.learningLanguage)}. Own language: ${languageName(l.nativeLanguage)}.`,
    `Level now: ${from.toUpperCase()}${l.knownWords != null ? ` (a word test says they know about ${l.knownWords.toLocaleString('en-US')} of the 5,000 most common words)` : ''}. This plan takes them to ${to.toUpperCase()}.`,
    `Main goal: ${goal}.`,
    `Job or field of study: ${l.occupation?.trim() || 'not said'}.`,
    `A date they must be ready for: ${l.targetDate?.trim() || 'none'}${l.targetNote?.trim() ? `. What they want to be by then: "${l.targetNote.trim()}"` : ''}.`,
    `What they want to learn first (their words): ${l.firstWords?.trim() ? `"${l.firstWords.trim()}"` : 'nothing asked'}.`,
  ].join('\n');
}

const deckRules = (from: LevelCode, language: string) => {
  const size = deckSize(from);
  return `A deck has ${size.min} to ${size.max} items in ${language}: practical language (useful words, phrases, phrasal verbs, collocations and expressions people really say), not rare words${from === 'a0' ? '; no idioms' : ''}. Each item has "text" (as a dictionary shows it, at most 60 characters), "kind" (${ITEM_KINDS.join(', ')}) and "band" (${BANDS.join(', ')}: about a quarter easy, half at_level, a quarter stretch, easiest first). A deck also has exactly 5 "spares": harder items for the same situation, not among its items. "title": 2 to 5 words in ${language}. "situation": one line, when the learner needs these words.`;
};

export const TAILOR_SYSTEM =
  'You plan vocabulary for one learner of a language-learning app. You get a ready plan (a list of decks with their words) and what the learner told us. You change the plan so it fits this learner, and you change as little as needed. You are careful: every word you add is real, common and correctly spelled.';

export function tailorPrompt({ learner, from, to, template }: TailorInput): string {
  const language = languageName(learner.learningLanguage), native = languageName(learner.nativeLanguage);
  const decks = template.decks.map((d, i) => `${i + 1}. ${d.title}${d.situation ? ` (${d.situation})` : ''}: ${d.items.map((item) => item.text).join('; ')}`).join('\n');
  return `The learner:
${learnerLines(learner, from, to)}

The ready plan, ${template.decks.length} decks in order:
${decks}

Tailor it:
- "firstDeck": the most personal deck, made for what this learner asked to learn first, their job and their goal, at their level. ${deckRules(from, language)} Do not repeat words that a later deck teaches unless they are the heart of this deck. If the learner asked for nothing and told us nothing to build on, set "firstDeck" to null: the plan is then used as it is.
- "order": the deck numbers of the ready plan in the best order for this learner (what they need soonest first). Leave a number out only when that deck clearly does not fit this learner (for example they said they never travel). Keep at least ${Math.ceil(template.decks.length * MIN_KEPT)} decks.
- "sentence": one short sentence in ${language} for this learner about what the plan gives them, at most 8 words, like "Ready for your interview on 20 January." or "You can reach ${to.toUpperCase()}." Use their date and their aim when they gave them.
- "sentenceTranslation": the same sentence in ${native}${native === language ? ' (the two languages are the same: send an empty text)' : ''}.
- "titleTranslations": the title of every deck of the new plan in ${native}, in the new order (the first deck first when there is one).${native === language ? ' The two languages are the same: send an empty list.' : ''}`;
}

const DECK_SCHEMA = obj({ title: str, situation: str, items: list(obj({ text: str, kind: { type: 'string', enum: ITEM_KINDS }, band: { type: 'string', enum: BANDS } })), spares: list(obj({ text: str, kind: { type: 'string', enum: ITEM_KINDS } })) });
const TAILOR_SCHEMA = obj({ sentence: str, sentenceTranslation: str, firstDeck: { anyOf: [DECK_SCHEMA, { type: 'null' }] }, order: list({ type: 'integer' }), titleTranslations: list(str) });

// No template (any learned language but English): the model makes the skeleton. First the deck names, then the words
// of a few decks per call, at the same time, so no single answer is very long.
const DECKS = 40;
const PER_CALL = 8;
const OUTLINE_SCHEMA = obj({ sentence: str, sentenceTranslation: str, decks: list(obj({ title: str, titleTranslation: str, situation: str })) });
const WORDS_SCHEMA = obj({ decks: list(obj({ items: DECK_SCHEMA.properties.items!, spares: DECK_SCHEMA.properties.spares! })) });
const OutlineSchema = z.object({ sentence: z.string().nullish(), sentenceTranslation: z.string().nullish(), decks: z.array(z.object({ title: z.string(), titleTranslation: z.string().nullish(), situation: z.string().nullish() })).min(4) });
const WordsSchema = z.object({ decks: z.array(z.object({ items: z.array(z.unknown()), spares: z.array(z.unknown()).nullish() })) });

export function claudePlanTailor(apiKey: string, fetchFn: Fetch = fetch): PlanTailor {
  return {
    tailor: (input) => askJson({ apiKey, fetchFn, model: STRONG_MODEL, system: TAILOR_SYSTEM, prompt: tailorPrompt(input), schema: TAILOR_SCHEMA, maxTokens: 8000, timeoutMs: 120_000, effort: 'low' }),
    async skeleton({ learner, from, to }) {
      const language = languageName(learner.learningLanguage), native = languageName(learner.nativeLanguage);
      const who = `The learner:\n${learnerLines(learner, from, to)}`;
      const outline = OutlineSchema.parse(
        await askJson({
          apiKey, fetchFn, model: STRONG_MODEL, system: TAILOR_SYSTEM, schema: OUTLINE_SCHEMA, maxTokens: 6000, timeoutMs: 120_000,
          prompt: `${who}\n\nPlan their next 1,000 words of ${language} as ${DECKS} decks, in the order they should learn them: the situations they need most for their goal, their job and their level. The first deck is the most personal one: what they asked to learn first.\nFor each deck: "title" (2 to 5 words in ${language}), "titleTranslation" (the title in ${native}), "situation" (one line in English: when the learner needs these words).\n"sentence": one short sentence in ${language} about what the plan gives them, at most 8 words.\n"sentenceTranslation": the same sentence in ${native}.`,
        }),
      );
      const groups: (typeof outline.decks)[] = [];
      for (let at = 0; at < outline.decks.length; at += PER_CALL) groups.push(outline.decks.slice(at, at + PER_CALL));
      const filled = await Promise.all(
        groups.map(async (group) => {
          const { decks } = WordsSchema.parse(
            await askJson({
              apiKey, fetchFn, model: FAST_MODEL, system: TAILOR_SYSTEM, schema: WORDS_SCHEMA, maxTokens: 16000, timeoutMs: 150_000,
              prompt: `${who}\n\nTheir plan has these decks (all of them, so you know what the other decks teach):\n${outline.decks.map((d, i) => `${i + 1}. ${d.title}`).join('\n')}\n\nWrite the words of these ${group.length} decks only, in this order:\n${group.map((d) => `- ${d.title} (${d.situation ?? ''})`).join('\n')}\n${deckRules(from, language)} Leave "title" and "situation" out: send "items" and "spares" for each deck. Do not use a word that clearly belongs to another deck of the plan.`,
            }),
          );
          if (decks.length !== group.length) throw new Error('wrong number of decks');
          return group.map((d, i) => ({ ...d, ...decks[i]! }));
        }),
      );
      return { sentence: outline.sentence, sentenceTranslation: outline.sentenceTranslation, decks: filled.flat() };
    },
  };
}

// The stand-in for tests and local runs with no key. A first deck only when the learner asked for something.
const made = (title: string, prefix: string, n: number): SkeletonDeck => ({
  title,
  situation: 'Made for you.',
  items: Array.from({ length: n }, (_, i) => ({ text: `${prefix} ${i + 1}`, kind: 'word' as const, band: BANDS[i % 3]! })),
  spares: Array.from({ length: 5 }, (_, i) => ({ text: `${prefix} extra ${i + 1}`, kind: 'phrase' as const })),
});
export const fixturePlanTailor: PlanTailor = {
  tailor: async ({ learner, from, template }) => {
    const asked = learner.firstWords?.trim() || learner.occupation?.trim() || learner.targetNote?.trim();
    return {
      sentence: null,
      firstDeck: asked ? made(`For you: ${asked}`.slice(0, 60), 'my word', deckSize(from).min) : null,
      order: template.decks.map((_, i) => i + 1),
      titleTranslations: [],
    };
  },
  skeleton: async ({ from }) => ({ sentence: null, decks: Array.from({ length: 4 }, (_, d) => made(`Mazo ${d + 1}`, `palabra ${d + 1}`, deckSize(from).min)) }),
};
