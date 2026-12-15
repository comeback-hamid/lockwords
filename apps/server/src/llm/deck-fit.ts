import { z } from 'zod';

import { aboveText, CONTENT_RULES, DIFFICULTY } from '../plan/content-rules.js';
import type { Learner } from '../plan/learner.js';
import { rankOf } from '../plan/level.js';
import { askJson, JUDGE_MODEL, list, obj, str, STRONG_MODEL, type Fetch } from '../plan/model.js';
import { learnsEnglish, type LevelCode } from '../plan/template.js';
import { CHANGE_SYSTEM, editPrompt, type ChangeDeck, type ChangeInput } from './change-plan.js';
import { learnerLines } from './tailor-plan.js';

// AI task (b20-level-fit, design.md D8; Hamid 2026-12-12): the deck-fit check. After the first round (10 swipes on new
// words) and after the 20-swipe notice, a judge (Claude Fable) looks at the next decks one by one and says for each:
// keep, harder, easier or replace, with the words to take out. Code checks the answer (`readVerdicts`); then the content
// writer (askJson: gpt-6.2-astra, Fable as the backup) writes the new words of the decks that change, with the plan
// change's own `editPrompt`. src/plan/fit.ts applies it. "Do not make every deck harder. Change only what needs it."

export const MAX_SEEN = 6; // decks the judge sees
export const MAX_CHANGED = 3; // decks that may change in one check
export const MAX_OUT = 5; // words that may leave one deck

export type FitSwipe = { word: string; swipe: string; band?: string }; // swipe: got_it | hard | too_easy (older rows: easy, known); band: the card's band
export type FitSignal = { source: 'first_round' | 'notice'; sign: 'easy' | 'hard'; swipes: FitSwipe[] };
export type FitInput = { learner: Learner; from: LevelCode; to: LevelCode; signal: FitSignal; decks: ChangeDeck[]; fixed: string[] };
export type Verdict = 'keep' | 'harder' | 'easier' | 'replace';
export type FitVerdict = { deck: number; verdict: Exclude<Verdict, 'keep'>; reason: string; out: string[] };
export type WriteGroup = { deck: ChangeDeck; harder: boolean; instruction: string }[];
export type DeckFitMaker = {
  judge(input: FitInput): Promise<unknown>; // checked by readVerdicts
  write(input: ChangeInput, group: WriteGroup): Promise<unknown>; // { decks: [{ drop, add, spares }] }, one per deck of the group
};

const AnswerSchema = z.object({ decks: z.array(z.unknown()) });
const OneSchema = z.object({ deck: z.number().int(), verdict: z.enum(['keep', 'harder', 'easier', 'replace']), reason: z.string().catch(''), out: z.array(z.string()).nullish() });
const key = (text: string) => text.trim().toLocaleLowerCase();

// The judge is never trusted: a deck it did not see or a word the deck does not have is left out; keep is keep (its
// words too); a change with no word of the deck is keep; the first 3 changes in plan order, the first 5 words each.
// A deck named twice: the first answer counts. Throws only on an answer that has no list of decks.
export function readVerdicts(raw: unknown, seen: ChangeDeck[]): FitVerdict[] {
  const { decks } = AnswerSchema.parse(raw);
  const named = new Set<number>();
  const out: FitVerdict[] = [];
  for (const item of decks) {
    const one = OneSchema.safeParse(item);
    if (!one.success) continue;
    const { deck: n, verdict, reason } = one.data;
    const d = seen[n - 1];
    if (!d || named.has(n)) continue;
    named.add(n);
    if (verdict === 'keep') continue;
    const words = new Map(d.items.map((i) => [key(i.text), i.text] as const));
    const picked = [...new Set((one.data.out ?? []).map(key))].flatMap((w) => (words.has(w) ? [words.get(w)!] : [])).slice(0, MAX_OUT);
    if (picked.length === 0) continue;
    out.push({ deck: n, verdict, reason: reason.trim(), out: picked });
  }
  return out.sort((a, b) => a.deck - b.deck).slice(0, MAX_CHANGED);
}

export const FIT_SYSTEM = `You check the vocabulary plan of one learner of a language-learning app. The learner just swiped some of their first new words, and the swipes say the words felt easy (or hard). You judge each deck on its own. A few swipes are a small sample: the first deck may have been easy or hard by accident, and that does not mean the other decks are. Keep a deck that fits. Change a deck only when its own words clearly do not fit this learner, in either direction.

${CONTENT_RULES}`;

const SWIPE: Record<string, string> = { too_easy: 'too easy', known: 'too easy', got_it: 'got it', easy: 'got it', hard: 'hard' };
const wordLine = (english: boolean) => (i: ChangeDeck['items'][number]) => {
  const rank = english ? rankOf(i.text) : null;
  return `${i.text} · ${i.kind} · ${i.band}${rank ? ` · rank ${rank}` : ''}`;
};

// How a deck is mixed, as the judge must know it (Hamid, 2026-12-15: 35 % at the level, 65 % a bit above;
// A0 has no "stretch" items). Without it a learner who finds the bit-above words hard looks like a learner in a plan
// that is too hard. Decks made before 2026-12-15 keep their words, so a few "easy" items can still be there.
function made(from: LevelCode): string {
  const count = `What counts most is how the learner swiped "at_level" items, and whether a deck's own "at_level" items are below or above this learner. When most of the "at_level" items they swiped were too easy, they are likely above this plan's level: then a deck whose "at_level" items are as common as (or more common than) the ones they knew is "harder". When most "at_level" items were hard, a deck whose "at_level" items are as rare as (or rarer than) those is "easier".`;
  if (from === 'a0') return `How the decks are made: every deck mixes on purpose a few "easy" items (warm-up words the learner may know) and mostly "at_level" items, and no "stretch" items, easiest first. So "too easy" swipes on "easy" items are expected and say little. ${count}`;
  return `How the decks are made: every deck is mixed on purpose, easiest first: about ${DIFFICULTY.at_level} % are "at_level" items and about ${DIFFICULTY.stretch} % are "stretch" items, a bit above the level. Older decks may also have a few "easy" items (warm-up words the learner may know) and fewer "stretch" items; that is fine too. ${aboveText(from)} So "too easy" swipes on "easy" items are expected and say little, and "hard" swipes on "stretch" items are expected too: a "stretch" item should feel new and a little hard. ${count} A deck is also "easier" when its "stretch" items are more than a bit above (rare, long or expert items), and "harder" when its "stretch" items are no harder than its "at_level" ones.`;
}

export function fitPrompt({ learner, from, to, signal, decks, fixed }: FitInput): string {
  const english = learnsEnglish(learner.learningLanguage);
  const felt = signal.sign === 'easy' ? 'easy' : 'hard';
  const when = signal.source === 'first_round' ? `their first ${signal.swipes.length} new words` : `their last ${signal.swipes.length} new words`;
  const question =
    signal.sign === 'easy'
      ? 'The learner knows these words and this deck was easy. Are the other decks easy like this, fine, or do they need to be harder or easier?'
      : 'Many of these words were hard for the learner. Are the other decks hard like this, fine, or do they need to be easier or harder?';
  return `The learner:
${learnerLines(learner, from, to)}

How they swiped ${when} (word · band · swipe; "too easy" = they already know it, "got it" = they learned it, "hard" = it was hard). These words felt ${felt}:
${signal.swipes.map((s) => `- ${s.word}${s.band ? ` · ${s.band}` : ''} · ${SWIPE[s.swipe] ?? s.swipe}`).join('\n')}

${made(from)}

Decks that are started or that the learner made (these do not change): ${fixed.length ? fixed.join('; ') : 'none'}.

The next ${decks.length} decks of the plan, in order. Each word is shown as text · kind · band (easy, at_level, stretch for this level)${english ? ' · rank (how common the word is in English; 1 = the most common)' : ''}:
${decks.map((d, i) => `${i + 1}. ${d.title}${d.situation ? ` (${d.situation})` : ''}\n${d.items.map(wordLine(english)).map((w) => `   ${w}`).join('\n')}`).join('\n')}

${question}
A few easy (or hard) words do not mean all words are. Do not make every deck harder. Change only what needs it, in either direction.

For each deck, answer:
- "deck": its number.
- "verdict": "keep" (it fits this learner), "harder" (its "at_level" words are clearly below the learner), "easier" (clearly above the learner) or "replace" (the level is right, but some words would be useless to this learner; use it rarely). A few easy items in a deck are never a reason to change it.
- "reason": one short sentence.
- "out": for a change, the words to take out (at most ${MAX_OUT}, written exactly as shown). Empty for keep.
At most ${MAX_CHANGED} decks may change. The learner is at ${from.toUpperCase()}, on the way to ${to.toUpperCase()}: harder means one step, never a jump.`;
}

// The writer's instruction for one deck, from the judge's verdict.
export function instructionOf(v: FitVerdict): string {
  const out = v.out.join('; ');
  const why = v.reason ? ` Why: ${v.reason}` : '';
  if (v.verdict === 'harder') return `Make this deck one step harder. Drop exactly these words: ${out}. Add the same number of harder, still useful items for the same situation.${why}`;
  if (v.verdict === 'easier') return `Make this deck easier. Drop exactly these words: ${out}. Add the same number of easier, very common items for the same situation.${why}`;
  return `Keep the same level. These words do not fit this learner: ${out}. Drop exactly them and add the same number of items at the same level that fit the learner and the situation.${why}`;
}

const VERDICT_SCHEMA = obj({ decks: list(obj({ deck: { type: 'integer' }, verdict: { type: 'string', enum: ['keep', 'harder', 'easier', 'replace'] }, reason: str, out: list(str) })) });
const ITEM = obj({ text: str, kind: { type: 'string' }, band: { type: 'string' } });
const EDIT_SCHEMA = obj({ decks: list(obj({ drop: list(str), add: list(ITEM), spares: list(obj({ text: str, kind: { type: 'string' } })) })) });

// The real models. The judge is always Claude Fable (no OpenAI key: the checker is never the writer's company).
export function claudeDeckFit(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): DeckFitMaker {
  return {
    judge: (input) => askJson({ apiKey, fetchFn, model: JUDGE_MODEL, system: FIT_SYSTEM, prompt: fitPrompt(input), schema: VERDICT_SCHEMA, maxTokens: 4000, timeoutMs: 60_000, effort: 'low' }),
    write: (input, group) => askJson({ apiKey, openaiKey, fetchFn, model: STRONG_MODEL, system: CHANGE_SYSTEM, prompt: editPrompt(input, group), schema: EDIT_SCHEMA, maxTokens: 8000, timeoutMs: 150_000, effort: 'low' }),
  };
}

// The stand-in for tests and local runs with no key: easy makes deck 1 harder, hard makes it easier (2 words each).
// A swiped word "fits" keeps every deck.
export const fixtureDeckFit: DeckFitMaker = {
  judge: async ({ signal, decks }) => {
    if (signal.swipes.some((s) => s.word === 'fits') || !decks[0]) return { decks: decks.map((_, i) => ({ deck: i + 1, verdict: 'keep', reason: 'fits', out: [] })) };
    return { decks: [{ deck: 1, verdict: signal.sign === 'easy' ? 'harder' : 'easier', reason: `the words look ${signal.sign}`, out: decks[0].items.slice(0, 2).map((i) => i.text) }] };
  },
  write: async (_input, group) => ({
    decks: group.map((g) => ({ drop: [], add: [1, 2].map((n) => ({ text: `${g.harder ? 'harder' : 'easier'} ${g.deck.title} ${n}`.slice(0, 60), kind: 'phrase', band: g.harder ? 'stretch' : 'easy' })), spares: [] })),
  }),
};
