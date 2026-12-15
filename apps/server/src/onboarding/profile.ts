import { z } from '@hono/zod-openapi';

export const LEVELS = ['brand_new', 'beginner', 'some_basics', 'intermediate', 'advanced'] as const;
export const GOALS = ['travel', 'work', 'move_abroad', 'family_friends', 'brain', 'school', 'exam', 'just_learn', 'other'] as const; // 'exam' is V2; 'just_learn' since 2026-12-14 (no special reason)
export const EXAMS = ['ielts', 'toefl', 'gre', 'cambridge', 'other'] as const;
// The two onboarding questions of 2026-12-14 (Figma O8b, O8c): how many language apps are on the phone, and would they pay.
export const LANGUAGE_APPS = ['none', 'one', 'two_or_three', 'four_or_more'] as const;
export const WOULD_PAY = ['yes', 'maybe', 'already_pays', 'no'] as const;
export const WORDS_PER_DAY = [5, 10, 15, 20] as const; // V3 (Hamid, 2026-12-08): 20 is new
export const DEFAULT_WORDS_PER_DAY = 10;
export const INTERESTS = [
  'food', 'travel', 'work', 'business', 'tech', 'science', 'music', 'movies', 'books', 'sports',
  'health', 'nature', 'animals', 'art', 'news', 'family', 'friends_dating', 'shopping', 'money', 'culture',
] as const;
export const MAX_INTERESTS = 5;
type Interest = (typeof INTERESTS)[number];

// Interests dropped on 2026-11-17 that map to one still on the list. Other dropped ones (fashion, gaming) are left out.
const OLD_INTERESTS: Record<string, Interest> = { cooking: 'food', fitness: 'health' };
const isInterest = (s: string): s is Interest => (INTERESTS as readonly string[]).includes(s);

// A saved row can hold old names. Read them clean: map, leave out the rest, keep each once. The row is not changed.
export function readInterests(saved: readonly string[]): Interest[] {
  const out: Interest[] = [];
  for (const s of saved) {
    const i = isInterest(s) ? s : OLD_INTERESTS[s];
    if (i && !out.includes(i)) out.push(i);
  }
  return out;
}

const language = z.string().trim().min(1).max(40);

export const ProfileSchema = z
  .object({
    learningLanguage: language,
    nativeLanguage: language,
    level: z.enum(LEVELS),
    knownWords: z.number().int().min(0).max(5000).nullable(),
    cefr: z.string().max(4).nullable(),
    goal: z.enum(GOALS),
    goalOther: z.string().trim().max(80).nullable(),
    interests: z
      .array(z.enum(INTERESTS))
      .max(MAX_INTERESTS) // V2 does not ask for interests: an empty list is fine (docs/v2/contract.md 1)
      .refine((list) => new Set(list).size === list.length, 'interests must be different'),
    // V2 (docs/v2/contract.md 1). All optional, so the V1 app's body still fits.
    exam: z.enum(EXAMS).nullable().optional(), // kept only with goal = 'exam'
    wordsPerDay: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]).optional(), // none = 10
    appLanguage: z.enum(['native', 'target']).nullable().optional(), // null = follow the level
    dailyMinutes: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional(), // b20: the daily minimum; none = keep what is saved (4 when nothing is)
    languageApps: z.enum(LANGUAGE_APPS).optional(), // none = keep what is saved (an older app does not ask)
    wouldPay: z.enum(WOULD_PAY).optional(), // the same
  })
  .openapi('Profile');

export type Profile = z.infer<typeof ProfileSchema>;
