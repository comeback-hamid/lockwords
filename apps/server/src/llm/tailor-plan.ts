import { z } from 'zod';

import { deckSize } from '../plan/check.js';
import type { Learner } from '../plan/learner.js';
import { askJson, list, obj, str, STRONG_MODEL, type Fetch } from '../plan/model.js';
import { BANDS, ITEM_KINDS, ModelDeckSchema, type LevelCode, type SkeletonDeck, type Template } from '../plan/template.js';
import { promptLanguage } from './make-deck.js';
import { bandRule, CONTENT_RULES, difficultyText, mixText, scriptRule, sparesRule } from '../plan/content-rules.js';
import { placeCore, syllabusOf, syllabusRule } from '../plan/syllabus.js';
import { LEVEL_CODES } from '../plan/template.js';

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
  firstDeck: ModelDeckSchema.nullish(), // A0–B1: its `core` says which core topic it is (0 = a theme deck)
  order: z.array(z.number()).nullish(), // deck numbers of the template (from 1), in the new order; a number left out = that deck is dropped
  titleTranslations: z.array(z.string()).nullish(), // one per deck of the new plan, in order
});
export const SkeletonAnswerSchema = z.object({ sentence: sentenceSchema, sentenceTranslation: sentenceTranslationSchema, decks: z.array(ModelDeckSchema).min(1) });

// The model may leave out a few decks ("no travel"), not most of the plan.
const MIN_KEPT = 0.7;

// `personal`: deck 1 was written by the model for this learner. `personalAt`: where the deck the model wrote for this
// learner is (null = none). From A0 to B1 (src/plan/syllabus.ts) a deck the model tagged as a theme deck (`core` 0) is
// not deck 1: it goes after the core block. A core deck the learner's wish picked stays first, and the plan's own deck
// of that core topic is left out. An untagged first deck (older stand-ins) is first, as before.
export function applyTailoring(template: Template, raw: unknown): { decks: SkeletonDeck[]; sentence: string | null; sentenceNative: string | null; personal: boolean; personalAt: number | null } {
  const answer = AnswerSchema.parse(raw);
  const all = template.decks.map((_, i) => i);
  const asked = [...new Set((answer.order ?? []).map((n) => n - 1))].filter((i) => Number.isInteger(i) && i >= 0 && i < all.length);
  const order = asked.length >= all.length * MIN_KEPT ? asked : all;
  const ordered = order.map((i) => template.decks[i]!);
  const from = (LEVEL_CODES as readonly string[]).includes(template.from) ? (template.from as LevelCode) : null;
  // The names come as a plain list, read by position. That is only safe when the first deck is deck 1. From A0 to B1 a
  // theme first deck (core 0) goes after the core block, and the model then lists the names in that final order as
  // often as "first deck first": every deck before the theme deck got the name of the deck after it (Hamid,
  // 2026-12-14: "Hello and Goodbye" was called "About me"). The two lists cannot be told apart, so none of them is
  // used: src/plan/texts.ts names the decks right after, and a deck with no name yet shows its title.
  const moved = !!from && !!syllabusOf(from) && answer.firstDeck?.core === 0;
  const translations = !moved && answer.titleTranslations?.length === ordered.length + (answer.firstDeck ? 1 : 0) ? answer.titleTranslations : null;
  const named = (d: SkeletonDeck, i: number) => ({ ...d, titleTranslation: translations?.[i]?.trim() || d.titleTranslation || null });
  const first = answer.firstDeck ? named(answer.firstDeck, 0) : null;
  const rest = ordered.map((d, i) => named(d, i + (first ? 1 : 0)));
  const text = { sentence: answer.sentence ?? null, sentenceNative: (answer.sentence && answer.sentenceTranslation) || null };
  if (!from || !syllabusOf(from)) return { decks: first ? [first, ...rest] : rest, ...text, personal: !!first, personalAt: first ? 0 : null };
  if (!first) return { decks: placeCore(rest, from), ...text, personal: false, personalAt: null };
  if (first.core == null) return { decks: [first, ...rest], ...text, personal: true, personalAt: 0 };
  if (first.core > 0) {
    const decks = placeCore([{ ...first, theme: false }, ...rest.filter((d) => d.core !== first.core)], from, { keepFirst: true });
    return { decks, ...text, personal: true, personalAt: 0 };
  }
  const mine = { ...first, theme: true };
  const decks = placeCore([mine, ...rest], from);
  const at = decks.indexOf(mine);
  return { decks, ...text, personal: at === 0, personalAt: at >= 0 ? at : null };
}

const GOAL: Record<string, string> = { travel: 'travel', work: 'work', move_abroad: 'moving abroad', family_friends: 'family and friends', brain: 'keeping the brain sharp', school: 'education (school or university)', exam: 'passing an exam', just_learn: 'learning a new language for its own sake', other: 'other' };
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

// The learner as a core deck's words see them (A0–B1): language and level only. A core deck is the same for every
// learner at this level (src/plan/syllabus.ts), so the job, the goal and what they typed never reach its words.
export function coreLines(l: Learner, from: LevelCode, to: LevelCode): string {
  return [`Learning: ${promptLanguage(l.learningLanguage)}. Own language: ${promptLanguage(l.nativeLanguage)}.`, `Level now: ${from.toUpperCase()}. This plan takes them to ${to.toUpperCase()}.`, 'This is a core deck of the level: the same words for every learner at this level, whatever their job or goal.'].join('\n');
}

const deckRules = (from: LevelCode, language: string) => {
  const size = deckSize(from);
  const script = scriptRule(language);
  const aim = Math.round((size.min + size.max) / 2);
  // The mix of kinds, then how hard the items are (Hamid, 2026-12-14: 10 % easy, 40 % at the level, 50 % a bit above; none for A0).
  const hard = difficultyText(from, aim);
  return `${script ? `${script} ` : ''}A deck has ${size.min} to ${size.max} items in ${language}. ${mixText(from, aim)}${hard ? ` ${hard}` : ''} Keep the same shares for another size. Each item has "text" (as a dictionary shows it, at most 60 characters), "kind" (${ITEM_KINDS.join(', ')}; a phrasal verb is "phrasal_verb" and counts as a collocation) and ${bandRule(from)} A deck also has ${sparesRule(from)} "title": 2 to 5 words in ${language}. "situation": one line, when the learner needs these words.`;
};

export const TAILOR_SYSTEM =
  'You plan vocabulary for one learner of a language-learning app. You get a ready plan (a list of decks with their words) and what the learner told us. You change the plan so it fits this learner, and you change as little as needed. You are careful: every word you add is real, common and correctly spelled.\n\n' + CONTENT_RULES;

export function tailorPrompt({ learner, from, to, template }: TailorInput): string {
  const language = promptLanguage(learner.learningLanguage), native = promptLanguage(learner.nativeLanguage);
  const decks = template.decks.map((d, i) => `${i + 1}. ${d.title}${d.situation ? ` (${d.situation})` : ''}${d.core ? ` [core ${d.core}]` : d.theme ? ' [theme]' : ''}: ${d.items.map((item) => item.text).join('; ')}`).join('\n');
  const syllabus = syllabusOf(from);
  const translations = `- "titleTranslations": the title of every deck of the new plan in ${native}, in the new order (the first deck first when there is one).${native === language ? ' The two languages are the same: send an empty list.' : ''}`;
  if (syllabus)
    return `The learner:
${learnerLines(learner, from, to)}

The ready plan, ${template.decks.length} decks in order (a core deck says which core topic it is):
${decks}

${syllabusRule(from)}

Tailor it, and keep the core syllabus:
- "firstDeck": one deck made for what this learner typed, at their level, or null. ${deckRules(from, language)} Its "core": when what they typed is one of the core topics (for "talk with my neighbours": meeting people; for "ordering coffee": food and drink or the café), the number of that core topic, and the deck is made of that topic's everyday words: it becomes deck 1 in place of the plan's own deck of that topic. Otherwise (their job, field of study, hobby or exam) "core" is 0: a theme deck of everyday words only, which goes after the core syllabus, never first. Do not repeat words that a later deck teaches unless they are the heart of this deck. If the learner asked for nothing, set "firstDeck" to null.
- "order": the deck numbers of the ready plan. The core decks stay first, in their order; you may change the order of the decks after them (what they need soonest first). Leave a number out only when that deck clearly does not fit this learner (for example they said they never travel); never leave out a core deck. Keep at least ${Math.ceil(template.decks.length * MIN_KEPT)} decks.
${translations}`;
  return `The learner:
${learnerLines(learner, from, to)}

The ready plan, ${template.decks.length} decks in order:
${decks}

Tailor it:
${GOAL_FIRST}
- "firstDeck": the most personal deck, made for what this learner typed (what they want to reach or learn first), at their level. ${deckRules(from, language)} Do not repeat words that a later deck teaches unless they are the heart of this deck. If the learner asked for nothing and told us nothing to build on, set "firstDeck" to null: the plan is then used as it is.
- "order": the deck numbers of the ready plan in the best order for this learner (what they need soonest first). The first number is the deck that fits what they typed best, so the 2nd deck of the plan follows it too. Leave a number out only when that deck clearly does not fit this learner (for example they said they never travel). Keep at least ${Math.ceil(template.decks.length * MIN_KEPT)} decks.
${translations}`;
}

const DECK_SCHEMA = obj({ title: str, situation: str, items: list(obj({ text: str, kind: { type: 'string', enum: ITEM_KINDS }, band: { type: 'string', enum: BANDS } })), spares: list(obj({ text: str, kind: { type: 'string', enum: ITEM_KINDS } })) });
const TAILOR_SCHEMA = obj({ firstDeck: { anyOf: [DECK_SCHEMA, { type: 'null' }] }, order: list({ type: 'integer' }), titleTranslations: list(str) });
// From A0 to B1 the first deck says which core topic it is (0 = a theme deck).
const CORE_DECK_SCHEMA = obj({ ...DECK_SCHEMA.properties, core: { type: 'integer' } });
const TAILOR_CORE_SCHEMA = obj({ firstDeck: { anyOf: [CORE_DECK_SCHEMA, { type: 'null' }] }, order: list({ type: 'integer' }), titleTranslations: list(str) });

// No template (any learned language but English): the model makes the skeleton. First the deck names, then the words
// of a few decks per call, at the same time, so no single answer is very long.
const DECKS = 40;
const PER_CALL = 2;
const OUTLINE_SCHEMA = obj({ decks: list(obj({ title: str, situation: str })) });
// From A0 to B1 each deck of the outline says which core topic it is (0 = none) and whether it is a theme deck.
const OUTLINE_CORE_SCHEMA = obj({ decks: list(obj({ title: str, situation: str, core: { type: 'integer' }, theme: { type: 'boolean' } })) });
const WORDS_SCHEMA = obj({ decks: list(obj({ items: DECK_SCHEMA.properties.items!, spares: DECK_SCHEMA.properties.spares! })) });
const OutlineSchema = z.object({
  sentence: z.string().nullish(),
  sentenceTranslation: z.string().nullish(),
  decks: z.array(z.object({ title: z.string(), titleTranslation: z.string().nullish(), situation: z.string().nullish(), core: z.number().int().min(0).nullish().catch(null), theme: z.boolean().nullish().catch(null) })).min(4),
});
const WordsSchema = z.object({ decks: z.array(z.object({ items: z.array(z.unknown()), spares: z.array(z.unknown()).nullish() })) });
export type OutlineDeck = z.infer<typeof OutlineSchema>['decks'][number];

// The outline prompt. From A0 to B1 the teacher's core syllabus leads (src/plan/syllabus.ts); from B2 the learner does.
export function outlinePrompt({ learner, from, to }: SkeletonInput): string {
  const language = promptLanguage(learner.learningLanguage);
  const who = `The learner:\n${learnerLines(learner, from, to)}`;
  const syllabus = syllabusOf(from);
  if (!syllabus)
    return `${who}\n\nPlan their next 1,000 words of ${language} as ${DECKS} decks, in the order they should learn them: the situations they need most for their goal, their job and their level. The first deck is the most personal one. ${GOAL_FIRST}\nFor each deck: "title" (2 to 5 words in ${language}) and "situation" (at most 8 words in English: when the learner needs these words).`;
  return `${who}\n\nPlan their next 1,000 words of ${language} as ${DECKS} decks, in the order a good language teacher would teach them.\n${syllabusRule(from)}\nAfter the core decks come more everyday decks for their level, in teaching order (their goal picks which), and the few theme decks.\nFor each deck: "title" (2 to 5 words in ${language}), "situation" (at most 8 words in English: when the learner needs these words), "core" (the number of the core topic it teaches, 0 for any other deck) and "theme" (true only for a deck made for their job, field of study, hobby or exam).`;
}

// The words of a few decks of the outline. A core deck's words never see the learner's job or goal (coreLines).
export function wordsPrompt(input: SkeletonInput, outline: OutlineDeck[], group: OutlineDeck[]): string {
  const { learner, from, to } = input;
  const language = promptLanguage(learner.learningLanguage);
  const core = !!syllabusOf(from) && group.every((d) => !d.theme && (d.core ?? 0) > 0);
  const who = core ? `The learner:\n${coreLines(learner, from, to)}` : `The learner:\n${learnerLines(learner, from, to)}`;
  const theme = syllabusOf(from) && group.some((d) => d.theme) ? `\nA deck made for their job, study, hobby or exam (a theme deck) still teaches only everyday words a ${from.toUpperCase()} learner meets often: never a word of experts or of a trade.` : '';
  return `${who}\n\nTheir plan has these decks (all of them, so you know what the other decks teach):\n${outline.map((d, i) => `${i + 1}. ${d.title}`).join('\n')}\n\nWrite the words of these ${group.length} decks only, in this order:\n${group.map((d) => `- ${d.title} (${d.situation ?? ''})`).join('\n')}\n${deckRules(from, language)} Leave "title" and "situation" out: send "items" and "spares" for each deck. Do not use a word that clearly belongs to another deck of the plan.${theme}`;
}

// The two parts of a skeleton, apart, so an eval can make the outline and the words of only a few decks
// (scripts/plan-trap-eval.ts). The outline is put in the teacher's order (placeCore) before any word is written.
export function claudeSkeletonParts(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string) {
  const outline = async (input: SkeletonInput): Promise<OutlineDeck[]> => {
    const answer = OutlineSchema.parse(
      await askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: TAILOR_SYSTEM, schema: syllabusOf(input.from) ? OUTLINE_CORE_SCHEMA : OUTLINE_SCHEMA, maxTokens: 6000, timeoutMs: 120_000, prompt: outlinePrompt(input) }),
    );
    const plain = (d: OutlineDeck): OutlineDeck => ({ title: d.title, titleTranslation: d.titleTranslation, situation: d.situation });
    if (!syllabusOf(input.from)) return answer.decks.map(plain);
    // placeCore orders skeleton decks; the outline's decks have no words yet, so they are lent an empty list.
    const placed = placeCore(answer.decks.map((d) => ({ ...d, items: [] as SkeletonDeck['items'] })), input.from);
    return placed.map((d) => ({ ...plain(d as OutlineDeck), core: d.core ?? null, theme: d.theme ?? null }));
  };
  // A call that fails is tried once more alone: the outline and the other decks are kept (2026-12-08: one failed
  // call made the whole skeleton start again, about 40 s more). Core decks and other decks are never in one call.
  const fill = async (input: SkeletonInput, all: OutlineDeck[], which: OutlineDeck[] = all) => {
    const isCore = (d: OutlineDeck) => !!syllabusOf(input.from) && !d.theme && (d.core ?? 0) > 0;
    const at = which.map((_, i) => i);
    const groups: number[][] = [];
    for (const part of [at.filter((i) => isCore(which[i]!)), at.filter((i) => !isCore(which[i]!))]) for (let k = 0; k < part.length; k += PER_CALL) groups.push(part.slice(k, k + PER_CALL));
    const twice = <T>(run: () => Promise<T>) => run().catch(run);
    const out: SkeletonDeck[] = new Array(which.length);
    await Promise.all(
      groups.map((group) => twice(async () => {
        const decks = group.map((i) => which[i]!);
        const answer = WordsSchema.parse(await askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: TAILOR_SYSTEM, schema: WORDS_SCHEMA, maxTokens: 16000, timeoutMs: 150_000, prompt: wordsPrompt(input, all, decks) }));
        if (answer.decks.length !== group.length) throw new Error('wrong number of decks');
        group.forEach((i, k) => {
          const { core, theme, ...deck } = which[i]!;
          out[i] = { ...deck, ...(answer.decks[k]! as Pick<SkeletonDeck, 'items' | 'spares'>), ...(core != null ? { core } : {}), ...(theme != null ? { theme } : {}) };
        });
      })),
    );
    return out;
  };
  return { outline, fill };
}

// `openaiKey`: gpt-6.2-astra writes, the Claude model of each call is the backup (docs/content-recipe.md).
export function claudePlanTailor(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): PlanTailor {
  const parts = claudeSkeletonParts(apiKey, fetchFn, openaiKey);
  return {
    tailor: (input) => askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: TAILOR_SYSTEM, prompt: tailorPrompt(input), schema: syllabusOf(input.from) ? TAILOR_CORE_SCHEMA : TAILOR_SCHEMA, maxTokens: 8000, timeoutMs: 120_000, effort: 'low' }),
    async skeleton(input) {
      const outline = await parts.outline(input);
      return { decks: await parts.fill(input, outline) };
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
