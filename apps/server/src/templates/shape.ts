// The template file: docs/v2/contract.md section 2. A skeleton: names and word lists only.
import { z } from 'zod';

export const LEVELS = ['a0', 'a1', 'a2', 'b1', 'b2', 'c1', 'c2'] as const;
export const FOCUSES = ['general', 'work', 'ielts'] as const;
export const KINDS = ['word', 'phrase', 'phrasal_verb', 'collocation', 'idiom'] as const;
export const BANDS = ['easy', 'at_level', 'stretch'] as const;

const text = z.string().trim().min(1);
export const ItemSchema = z.object({ text, kind: z.enum(KINDS), band: z.enum(BANDS) });
export const SpareSchema = z.object({ text, kind: z.enum(KINDS) });
export const DeckSchema = z.object({ title: text, situation: text, items: z.array(ItemSchema), spares: z.array(SpareSchema) });
export const JudgedSchema = z.object({
  by: z.array(z.string()).min(2), // the two judge models
  score: z.number().min(0).max(100), // the mean of the two judges' scores at the last judging
  rounds: z.number().int().min(1), // how many times it was judged and fixed (3 at most)
  passed: z.boolean(),
  notes: z.string(),
});
export const TemplateSchema = z.object({
  id: text,
  learning: text,
  from: z.enum(LEVELS),
  to: z.enum(LEVELS),
  focus: z.enum(FOCUSES),
  decks: z.array(DeckSchema),
  judged: JudgedSchema,
});

export type Level = (typeof LEVELS)[number];
export type Focus = (typeof FOCUSES)[number];
export type Kind = (typeof KINDS)[number];
export type Item = z.infer<typeof ItemSchema>;
export type Spare = z.infer<typeof SpareSchema>;
export type Deck = z.infer<typeof DeckSchema>;
export type Judged = z.infer<typeof JudgedSchema>;
export type Template = z.infer<typeof TemplateSchema>;

// One journey = one template. `code` is the learned language's code, used in the id.
export type Journey = { code: string; learning: string; from: Level; to: Level; focus: Focus };

export const templateId = (j: Journey) => `${j.code}-${j.from}-${j.to}${j.focus === 'general' ? '' : `-${j.focus}`}`;

const en = (from: Level, to: Level, focus: Focus = 'general'): Journey => ({ code: 'en', learning: 'English', from, to, focus });
// The first nine (docs/product.md 7.7).
export const JOURNEYS: Journey[] = [en('a0', 'a1'), en('a1', 'a2'), en('a2', 'b1'), en('b1', 'b2'), en('b2', 'c1'), en('c1', 'c2'), en('b1', 'b2', 'work'), en('b2', 'c1', 'work'), en('b1', 'b2', 'ielts')];

// Sizes. A0 → A1 gets small decks, so its template is about 500 items, not 1,000.
export const DECKS = { min: 36, max: 44, aim: 40 };
export const SPARES = 5;
export const itemsPerDeck = (from: Level) => (from === 'a0' ? { min: 10, max: 15, aim: 12 } : { min: 20, max: 30, aim: 24 });
