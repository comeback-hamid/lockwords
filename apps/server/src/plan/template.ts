import { existsSync, readFileSync } from 'node:fs';

import { z } from 'zod';

import { LEVEL_CODE } from '../decks/band.js';
import type { Profile } from '../onboarding/profile.js';

// A plan skeleton: deck names and word lists only (docs/v2/contract.md 2). Templates are files made by stream A.
export const ITEM_KINDS = ['word', 'phrase', 'phrasal_verb', 'collocation', 'idiom'] as const;
export const BANDS = ['easy', 'at_level', 'stretch'] as const;
const itemText = z.string().trim().min(1).max(60); // a card's word is at most 60 characters
// A kind or band we do not know is read as the plain one: a template with a new label still loads.
export const ItemSchema = z.object({ text: itemText, kind: z.enum(ITEM_KINDS).catch('word'), band: z.enum(BANDS).catch('at_level') });
export const SpareSchema = z.object({ text: itemText, kind: z.enum(ITEM_KINDS).catch('word') });
export const SkeletonDeckSchema = z.object({
  title: z.string().trim().min(1).max(120),
  titleTranslation: z.string().trim().min(1).max(240).nullish(),
  situation: z.string().trim().max(300).nullish(),
  items: z.array(ItemSchema),
  spares: z.array(SpareSchema).nullish(),
  core: z.number().int().min(0).nullish(), // a draft's tags (src/plan/syllabus.ts); template files have none
  theme: z.boolean().nullish(),
});
// A deck in a model's answer (tailoring, a plan for a language with no template, a plan change). Forgiving: one bad
// word (too long, empty, not text) is left out and a side text that is too long is dropped, so one slip never costs the
// learner the whole answer (code review 2026-12-02, I1). The deck's checks (plan/check.ts) still judge what is left.
// Template files use the strict SkeletonDeckSchema above.
const kept = <T extends z.ZodType>(schema: T) => z.array(z.unknown()).transform((all) => all.flatMap((x) => { const r = schema.safeParse(x); return r.success ? [r.data as z.output<T>] : []; }));
export const ModelDeckSchema = z.object({
  title: z.string().trim().min(1).max(120),
  titleTranslation: z.string().trim().min(1).max(240).nullish().catch(null),
  situation: z.string().trim().max(300).nullish().catch(null),
  items: kept(ItemSchema),
  spares: kept(SpareSchema).nullish().catch(null),
  // Low-level plans (src/plan/syllabus.ts): which core topic a deck is (1 = the first; 0 = none), and whether it was
  // made for the learner's job, study, hobby or exam. Only the plan writer sets them; they order the plan, nothing else.
  core: z.number().int().min(0).nullish().catch(null),
  theme: z.boolean().nullish().catch(null),
});
export const modelItems = () => kept(ItemSchema);
export const modelSpares = () => kept(SpareSchema);
export const TemplateSchema = z.object({ id: z.string(), learning: z.string(), from: z.string(), to: z.string(), focus: z.string().nullish(), decks: z.array(SkeletonDeckSchema).min(1) });
export type SkeletonItem = z.infer<typeof ItemSchema>;
export type SkeletonDeck = { title: string; titleTranslation?: string | null; situation?: string | null; items: SkeletonItem[]; spares?: z.infer<typeof SpareSchema>[] | null; core?: number | null; theme?: boolean | null };
export type Template = z.infer<typeof TemplateSchema>;

export const LEVEL_CODES = ['a0', 'a1', 'a2', 'b1', 'b2', 'c1', 'c2'] as const;
export type LevelCode = (typeof LEVEL_CODES)[number];
type Levelled = Pick<Profile, 'level' | 'cefr'>;

// Where the learner is now (b20-level-fit, Hamid 2026-12-12; docs/vocab-engine.md 2.6): the learner's own pick, moved
// one level toward the word test when the two are two or more levels apart (picks B2, test A2 → B1; picks A1, test
// B2 → A2). One level apart or the same: the pick (the test is only "within one level", and the learner chose).
// "Advanced" is the top pick, so a C1 or C2 test agrees with it: C1. "Brand new" took no test: A0. No test, or one we
// cannot read: the pick. Before: the test won, unless it was two or more levels below the pick.
export function levelCode(p: Levelled): LevelCode {
  if (p.level === 'brand_new') return 'a0';
  const said = LEVEL_CODE[p.level] as LevelCode;
  const tested = p.cefr?.trim().toLowerCase();
  if (!tested || !(LEVEL_CODES as readonly string[]).includes(tested)) return said;
  const at = LEVEL_CODES.indexOf(said), test = LEVEL_CODES.indexOf(tested as LevelCode);
  if (p.level === 'advanced' && test > at) return 'c1';
  if (Math.abs(at - test) < 2) return said;
  return LEVEL_CODES[at + Math.sign(test - at)]!;
}
// The same level as Kai's prompts and the answers write it ("B1").
export const planCefr = (p: Levelled): string => levelCode(p).toUpperCase();

// The journey: one level up. A C2 learner gets the top journey.
export function journey(from: LevelCode): { from: LevelCode; to: LevelCode } {
  const at = Math.min(LEVEL_CODES.indexOf(from), LEVEL_CODES.length - 2);
  return { from: LEVEL_CODES[at]!, to: LEVEL_CODES[at + 1]! };
}

// Templates exist only for learners of English in this version (docs/product.md 7.1).
export const learnsEnglish = (learningLanguage: string) => ['en', 'english'].includes(learningLanguage.trim().toLowerCase());

// The template ids to try, best first: the goal's own template for the level, then the everyday one.
export function templateIds(p: Levelled & { learningLanguage: string; goal: string; exam?: string | null }): string[] {
  if (!learnsEnglish(p.learningLanguage)) return [];
  const { from, to } = journey(levelCode(p));
  const base = `en-${from}-${to}`;
  const focus = p.goal === 'work' ? 'work' : p.goal === 'exam' && p.exam === 'ielts' ? 'ielts' : null;
  return focus ? [`${base}-${focus}`, base] : [base];
}

export const TEMPLATE_DIR = new URL('../../templates/', import.meta.url).pathname;
export type TemplateReader = (ids: string[]) => Template | null;
// The first of these templates that is on disk and has the right shape. null = none (the model then makes the skeleton).
export const readTemplates =
  (dir: string = TEMPLATE_DIR): TemplateReader =>
  (ids) => {
    for (const id of ids) {
      const file = `${dir.replace(/\/$/, '')}/${id}.json`;
      if (!existsSync(file)) continue;
      const parsed = TemplateSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      if (parsed.success) return parsed.data;
    }
    return null;
  };
