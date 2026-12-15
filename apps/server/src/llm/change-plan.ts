import { z } from 'zod';

import { checkSkeleton, deckSize } from '../plan/check.js';
import type { Learner } from '../plan/learner.js';
import { askJson, list, obj, str, STRONG_MODEL, type Fetch } from '../plan/model.js';
import { BANDS, ITEM_KINDS, modelItems, modelSpares, ModelDeckSchema, SpareSchema, type LevelCode, type SkeletonDeck, type SkeletonItem } from '../plan/template.js';
import { promptLanguage } from './make-deck.js';
import { learnerLines } from './tailor-plan.js';
import { addedText, bandRule, CONTENT_RULES, difficultyText, mixText, scriptRule, sparesRule } from '../plan/content-rules.js';

// AI task: change a learner's plan when they ask Kai for it (docs/product.md 7.2, stream H). One strong model call
// gets the decks that can still change (not started) and the learner's request, and says what to do: decks to remove,
// decks to edit and decks to add. The words of the edited and the new decks are then written by the fast model, a few
// decks per call, at the same time. The model never sends the whole plan back. The code applies the answer
// (`applyChange`) and checks every deck it touched with the plan's own check (src/plan/check.ts).

type Spare = z.infer<typeof SpareSchema>;
// A deck that can change, as the model is shown it (numbered from 1, in plan order).
export type ChangeDeck = { id: string; title: string; titleTranslation: string | null; situation: string | null; items: SkeletonItem[]; spares: Spare[] };
export type ChangeInput = { learner: Learner; from: LevelCode; to: LevelCode; request: string; decks: ChangeDeck[]; fixed: string[] }; // fixed: titles of decks that cannot change
export type PlanChanger = { change(input: ChangeInput): Promise<unknown> }; // checked by applyChange

const AnswerSchema = z.object({
  remove: z.array(z.number().int()).nullish(),
  edit: z
    .array(
      z.object({
        deck: z.number().int(),
        harder: z.boolean().nullish(),
        title: z.string().trim().min(1).max(120).nullish(),
        titleTranslation: z.string().trim().min(1).max(240).nullish().catch(null),
        drop: z.array(z.string()).nullish(),
        add: modelItems().nullish(), // a bad word is left out, not the whole answer (I1)
        spares: modelSpares().nullish(), // new spares; left out = the deck keeps its own
      }),
    )
    .nullish(),
  add: z.array(z.object({ after: z.number().int(), deck: ModelDeckSchema })).nullish(),
});

// What Kai's card says (titles).
// b20-level-fit: `easier` = decks made easier by the deck-fit check (also counted in `changed`, so older apps show them);
// `kept` = decks the check looked at and kept. Both are left out by a chat change.
export type ChangeSummary = { added: string[]; harder: string[]; changed: string[]; removed: string[]; easier?: string[]; kept?: number };
export type ChangeStep = { kind: 'keep'; id: string } | { kind: 'remove'; id: string } | { kind: 'edit'; id: string; deck: SkeletonDeck };
export type ChangeResult = {
  decks: ChangeStep[]; // one per deck that could change, in the same order
  adds: { after: string | null; deck: SkeletonDeck }[]; // after: the deck it follows; null = before the first deck that can change
  summary: ChangeSummary;
};

const key = (text: string) => text.trim().toLocaleLowerCase();
const wordsOf = (d: { items: { text: string }[]; spares?: { text: string }[] | null }) => [...d.items, ...(d.spares ?? [])].map((i) => i.text);
// One deck through the plan's check. null = it is not a deck any more (too few words left).
const checked = (deck: SkeletonDeck, from: LevelCode, taken: string[], english: boolean): SkeletonDeck | null => {
  try {
    return checkSkeleton([deck], from, { taken, english })[0] ?? null;
  } catch {
    return null;
  }
};

// Applies the model's answer to the decks that can change. Throws on an answer that cannot be used.
// `taken`: every word of the learner's other decks (started, own, single words).
// `english`: a learner of English, so the frequency step of the level check runs too (src/plan/level.ts).
export function applyChange({ decks, from, taken, english = false }: { decks: ChangeDeck[]; from: LevelCode; taken: readonly string[]; english?: boolean }, raw: unknown): ChangeResult {
  const answer = AnswerSchema.parse(raw);
  const at = (n: number) => (Number.isInteger(n) && n >= 1 && n <= decks.length ? n - 1 : -1);
  const removed = new Set((answer.remove ?? []).map(at).filter((i) => i >= 0));
  // "No travel decks" may take a few decks out, never most of what is left.
  if (removed.size > Math.max(1, decks.length / 2)) throw new Error('too many decks removed');
  const edits = new Map((answer.edit ?? []).map((e) => [at(e.deck), e] as const).filter(([i]) => i >= 0 && !removed.has(i)));

  // Words that stay where they are: the other decks, and the decks of this list that are not touched.
  const seen = [...taken, ...decks.flatMap((d, i) => (removed.has(i) || edits.has(i) ? [] : wordsOf(d)))];
  const summary: ChangeSummary = { added: [], harder: [], changed: [], removed: [] };
  const steps: ChangeStep[] = decks.map((d, i) => {
    if (removed.has(i)) {
      summary.removed.push(d.title);
      return { kind: 'remove', id: d.id };
    }
    const edit = edits.get(i);
    if (!edit) return { kind: 'keep', id: d.id };
    const drop = new Set((edit.drop ?? []).map(key));
    const kept = d.items.filter((item) => !drop.has(key(item.text)));
    const deck = checked({ title: edit.title ?? d.title, titleTranslation: edit.titleTranslation ?? d.titleTranslation, situation: d.situation, items: [...kept, ...(edit.add ?? [])], spares: edit.spares?.length ? edit.spares : d.spares }, from, seen, english);
    const same = deck && deck.title === d.title && deck.items.length === d.items.length && deck.items.every((item, n) => key(item.text) === key(d.items[n]!.text));
    if (!deck || same) {
      seen.push(...wordsOf(d));
      return { kind: 'keep', id: d.id };
    }
    seen.push(...wordsOf(deck));
    (edit.harder ? summary.harder : summary.changed).push(deck.title);
    return { kind: 'edit', id: d.id, deck };
  });

  // New decks, in plan order. A new deck must be a whole deck for this level.
  const size = deckSize(from);
  const adds = (answer.add ?? [])
    .map((a, n) => ({ ...a, n, after: Math.min(Math.max(a.after, 0), decks.length) }))
    .sort((a, b) => a.after - b.after || a.n - b.n)
    .flatMap((a) => {
      const deck = checked(a.deck, from, seen, english);
      if (!deck || deck.items.length < size.min) return [];
      seen.push(...wordsOf(deck));
      summary.added.push(deck.title);
      return [{ after: a.after === 0 ? null : decks[a.after - 1]!.id, deck }];
    });

  if (!summary.added.length && !summary.harder.length && !summary.changed.length && !summary.removed.length) throw new Error('nothing changed');
  return { decks: steps, adds, summary };
}

export const CHANGE_SYSTEM =
  'You plan vocabulary for one learner of a language-learning app. The learner has a plan: a list of decks with their words. They asked their tutor to change it. You say exactly what to change, and you change only what the request needs. You are careful: every word you add is real, common and correctly spelled, and fits the learner’s level.\n\n' + CONTENT_RULES;

const marked = (d: ChangeDeck) => d.items.map((item) => `${item.text}${item.band === 'easy' ? ' [easy]' : item.band === 'stretch' ? ' [stretch]' : ''}`).join('; ');
const itemRules = (from: LevelCode, language: string) =>
  `Items are in ${language}: practical language (useful words, phrases, phrasal verbs, collocations and expressions people really say), not rare words${from === 'a0' ? '; no idioms' : ''}. Each item has "text" (as a dictionary shows it, at most 60 characters), "kind" (${ITEM_KINDS.join(', ')}) and "band" (${BANDS.join(', ')}).${scriptRule(language) ? ` ${scriptRule(language)}` : ''}`;

// Step 1, the strong model: what changes. It names decks; it writes no words (those come in step 2, in smaller calls
// at the same time, so no answer is very long: one answer with the words of 40 decks took minutes and was cut off).
export function changePrompt({ learner, from, to, request, decks, fixed }: ChangeInput): string {
  const language = promptLanguage(learner.learningLanguage), native = promptLanguage(learner.nativeLanguage);
  const shown = decks.map((d, i) => `${i + 1}. ${d.title}${d.situation ? ` (${d.situation})` : ''}: ${marked(d)}`).join('\n');
  return `The learner:
${learnerLines(learner, from, to)}

Decks they already started or made themselves. These cannot change:
${fixed.length ? fixed.map((t) => `- ${t}`).join('\n') : '- none'}

The decks that can change, ${decks.length} in plan order (each with its words; [easy] marks the easiest ones and [stretch] the ones a bit above the level, ${from === 'a0' ? 'about half' : 'half or more'} of a deck):
${shown}

The learner asked: "${request}"

Say what to change. You name the decks; another step writes the words.
- "remove": the numbers of decks to take out of the plan. Only when the request asks for it (for example "no travel decks"). Never more than half of the decks.
- "edit": groups of decks whose words change. For each group: "decks" (their numbers), "harder" (true only when the request is to make the plan harder) and "instruction": one or two plain sentences for the word writer about what to change in each of these decks (for example "Replace the least useful single words with common phrasal verbs that fit the deck's situation."). A request about the whole plan (harder, easier, more of one kind of language) names every deck that is not removed. Do not name a deck that stays as it is.
- "add": new decks, when the request asks for a topic or a kind of language the plan does not have. For each: "after" (the number of the deck it comes after; 0 = first, so the learner gets it soon), "title" (2 to 5 words in ${language}), "titleTranslation" (the title in ${native}) and "situation" (one line in English: when the learner needs these words). Add 1 to 4 decks unless the learner names a number.
- The learner is at ${from.toUpperCase()}, on the way to ${to.toUpperCase()}. Harder means one step, not a jump.
- Send empty lists for what does not change.`;
}

// Step 2, the fast model: the words of a few decks.
export function editPrompt(input: ChangeInput, group: { deck: ChangeDeck; harder: boolean; instruction: string }[]): string {
  const { learner, from, to } = input;
  const language = promptLanguage(learner.learningLanguage);
  return `The learner:
${learnerLines(learner, from, to)}

They asked their tutor to change their plan: "${input.request}"

Change these ${group.length} decks, in this order. For each deck send "drop" (words to take out, written exactly as shown, without the marks), "add" (new items) and "spares".
${group.map((g, i) => `${i + 1}. ${g.deck.title}${g.deck.situation ? ` (${g.deck.situation})` : ''}\n   Words: ${marked(g.deck)}\n   What to do: ${g.instruction}`).join('\n')}

Rules:
- Keep each deck about the same size: add as many items as you drop. Change 5 to 8 items per deck unless the instruction needs more.
- Harder: drop the ${from === 'a0' ? '[easy] items' : '[easy] items first, then the easiest ones with no mark,'} and add harder, still useful items for the same situation: one step up, never rare or bookish words. Easier: drop the hardest [stretch] items and add easier, very common ones.
- ${itemRules(from, language)} Mark new items by how hard they are for this learner.${addedText(from) ? ` ${addedText(from)}` : ''}
- "spares": when the deck gets harder or easier, 5 new spare items for the same situation, ${from === 'a0' ? "a little harder than the deck's new items" : "as hard as the deck's hardest new items, never two levels up"}. Else an empty list.
- Every item stays at the learner’s level${from === 'a0' ? '' : ' or a bit above it'} (${from.toUpperCase()} now, on the way to ${to.toUpperCase()}).
- Never add a word that is already in one of these decks.`;
}

export function newDecksPrompt(input: ChangeInput, outline: { title: string; situation: string }[]): string {
  const { learner, from, to } = input;
  const language = promptLanguage(learner.learningLanguage);
  const size = deckSize(from);
  return `The learner:
${learnerLines(learner, from, to)}

They asked their tutor to change their plan: "${input.request}"

Their plan already has these decks: ${[...input.fixed, ...input.decks.map((d) => d.title)].join('; ')}.
Words the plan already teaches. Never use one of them again: ${input.decks.flatMap((d) => d.items.map((item) => item.text)).join('; ')}.

Write the words of these ${outline.length} new decks, in this order:
${outline.map((d) => `- ${d.title} (${d.situation})`).join('\n')}

Each deck has ${size.max} items (never fewer than ${size.min}). ${itemRules(from, language)} ${mixText(from, size.max)}${difficultyText(from, size.max) ? ` ${difficultyText(from, size.max)}` : ''} ${bandRule(from)} Each deck also has ${sparesRule(from)} Do not use a word that clearly belongs to another deck of the plan.`;
}

const ITEM = obj({ text: str, kind: { type: 'string', enum: ITEM_KINDS }, band: { type: 'string', enum: BANDS } });
const SPARE = obj({ text: str, kind: { type: 'string', enum: ITEM_KINDS } });
const OUTLINE_SCHEMA = obj({
  remove: list({ type: 'integer' }),
  edit: list(obj({ decks: list({ type: 'integer' }), harder: { type: 'boolean' }, instruction: str })),
  add: list(obj({ after: { type: 'integer' }, title: str, titleTranslation: str, situation: str })),
});
const EDIT_SCHEMA = obj({ decks: list(obj({ drop: list(str), add: list(ITEM), spares: list(SPARE) })) });
const NEW_SCHEMA = obj({ decks: list(obj({ items: list(ITEM), spares: list(SPARE) })) });
const OutlineSchema = z.object({
  remove: z.array(z.number().int()).nullish(),
  edit: z.array(z.object({ decks: z.array(z.number().int()), harder: z.boolean().nullish(), instruction: z.string().trim().min(1).max(600) })).nullish(),
  add: z.array(z.object({ after: z.number().int(), title: z.string().trim().min(1).max(120), titleTranslation: z.string().nullish(), situation: z.string().nullish() })).nullish(),
});
const EditWordsSchema = z.object({ decks: z.array(z.object({ drop: z.array(z.string()).nullish(), add: z.array(z.unknown()).nullish(), spares: z.array(z.unknown()).nullish() })) });
const NewWordsSchema = z.object({ decks: z.array(z.object({ items: z.array(z.unknown()), spares: z.array(z.unknown()).nullish() })) });

export const EDITS_PER_CALL = 6;
export const MAX_NEW_DECKS = 6;

// One strong call for what changes, then the words in parallel with the fast model. A word call that fails loses only
// its own decks: they stay as they are. The answer has the shape `applyChange` reads.
export function claudePlanChanger(apiKey: string, fetchFn: Fetch = fetch, openaiKey?: string): PlanChanger {
  const ask = (model: string, prompt: string, schema: object, maxTokens: number, timeoutMs: number) => askJson({ apiKey, openaiKey, fetchFn, model, system: CHANGE_SYSTEM, prompt, schema, maxTokens, timeoutMs, effort: 'low' });
  return {
    async change(input) {
      const outline = OutlineSchema.parse(await ask(STRONG_MODEL, changePrompt(input), OUTLINE_SCHEMA, 4000, 120_000));
      const remove = outline.remove ?? [];
      // One instruction per deck (the first group that names it wins).
      const perDeck = new Map<number, { deck: ChangeDeck; harder: boolean; instruction: string }>();
      for (const e of outline.edit ?? []) for (const n of e.decks) if (input.decks[n - 1] && !remove.includes(n) && !perDeck.has(n)) perDeck.set(n, { deck: input.decks[n - 1]!, harder: !!e.harder, instruction: e.instruction });
      const numbers = [...perDeck.keys()].sort((a, b) => a - b);
      const groups: number[][] = [];
      for (let at = 0; at < numbers.length; at += EDITS_PER_CALL) groups.push(numbers.slice(at, at + EDITS_PER_CALL));
      const news = (outline.add ?? []).slice(0, MAX_NEW_DECKS).map((d) => ({ ...d, situation: d.situation?.trim() || '' }));

      const [edits, added] = await Promise.all([
        Promise.all(
          groups.map(async (group) => {
            try {
              const { decks } = EditWordsSchema.parse(await ask(STRONG_MODEL, editPrompt(input, group.map((n) => perDeck.get(n)!)), EDIT_SCHEMA, 8000, 150_000));
              if (decks.length !== group.length) return [];
              return group.map((n, i) => ({ deck: n, harder: perDeck.get(n)!.harder, drop: decks[i]!.drop ?? [], add: decks[i]!.add ?? [], spares: decks[i]!.spares ?? [] }));
            } catch {
              return [];
            }
          }),
        ),
        (async () => {
          if (news.length === 0) return [];
          try {
            const { decks } = NewWordsSchema.parse(await ask(STRONG_MODEL, newDecksPrompt(input, news), NEW_SCHEMA, 12_000, 150_000));
            if (decks.length !== news.length) return [];
            return news.map((d, i) => ({ after: d.after, deck: { title: d.title, titleTranslation: d.titleTranslation ?? null, situation: d.situation || null, items: decks[i]!.items, spares: decks[i]!.spares ?? [] } }));
          } catch {
            return [];
          }
        })(),
      ]);
      return { remove, edit: edits.flat(), add: added };
    },
  };
}

// The stand-in for tests and local runs with no key. It reads a few plain requests:
// "harder" / "too easy" changes every deck, "no <word>" removes the decks with that word in the title,
// "about <topic>" or "more <kind>" adds one deck.
const made = (title: string, prefix: string, n: number): SkeletonDeck => ({
  title,
  titleTranslation: null,
  situation: 'Made for you.',
  items: Array.from({ length: n }, (_, i) => ({ text: `${prefix} ${i + 1}`, kind: 'phrase' as const, band: BANDS[i % 3]! })),
  spares: Array.from({ length: 5 }, (_, i) => ({ text: `${prefix} extra ${i + 1}`, kind: 'phrase' as const })),
});
export const fixturePlanChanger: PlanChanger = {
  change: async ({ request, decks, from }) => {
    const harder = /harder|too easy|dif[ií]cil/i.test(request);
    const without = /\bno (\w+)|\bsin (\w+)/i.exec(request);
    const topic = /about ([\w ]+?)(?:[.,!]|$)|sobre ([\w ]+?)(?:[.,!]|$)|more ([\w ]+?)(?:[.,!]|$)|m[aá]s ([\w ]+?)(?:[.,!]|$)/i.exec(request);
    const word = (without?.[1] ?? without?.[2])?.toLowerCase();
    const remove = word ? decks.flatMap((d, i) => (d.title.toLowerCase().includes(word) ? [i + 1] : [])) : [];
    const subject = (topic?.[1] ?? topic?.[2] ?? topic?.[3] ?? topic?.[4])?.trim();
    const add = subject && !/dif[ií]cil|harder/i.test(subject) ? [{ after: 0, deck: made(`More: ${subject}`.slice(0, 60), subject.slice(0, 40), deckSize(from).min) }] : [];
    const edit = harder || (!remove.length && !add.length) ? decks.flatMap((d, i) => (remove.includes(i + 1) ? [] : [{ deck: i + 1, harder, drop: d.items.slice(0, 2).map((item) => item.text), add: [1, 2].map((n) => ({ text: `harder ${d.title} ${n}`.slice(0, 60), kind: 'phrase' as const, band: 'stretch' as const })) }])) : [];
    return { remove, edit, add };
  },
};
