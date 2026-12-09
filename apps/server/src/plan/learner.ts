import type { Profile } from '../onboarding/profile.js';
import { levelCode, type LevelCode } from './template.js';

// What the plan knows about a learner: the profile and the answers from the onboarding chat (docs/v2/contract.md 1).
export type Learner = Pick<Profile, 'learningLanguage' | 'nativeLanguage' | 'level' | 'knownWords' | 'cefr' | 'goal' | 'goalOther'> & {
  exam: string | null;
  wordsPerDay: number;
  appLanguage?: string | null; // 'native' | 'target'; null = follow the level
  name: string | null;
  occupation: string | null;
  targetDate: string | null;
  targetNote: string | null;
  firstWords: string | null;
  goalAnswer?: string | null; // round 2: what they want to reach in the next 3 to 6 months, in their words. Not set by app builds before round 2.
};

const EXAM: Record<string, string> = { ielts: 'IELTS', toefl: 'TOEFL', gre: 'GRE', cambridge: 'Cambridge exam' };
const day = (iso: string | null) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : null;
};

// The sentence on the plan band when the model gave none: built from the goal, in plain English.
export function fallbackSentence(l: Pick<Learner, 'goal' | 'exam' | 'targetDate'>, to: LevelCode): string {
  const date = day(l.targetDate);
  if (l.goal === 'exam') return `Ready for your ${EXAM[l.exam ?? ''] ?? 'exam'}${date ? ` on ${date}` : ''}.`;
  if (date) return `Ready by ${date}.`;
  return `You can reach ${to.toUpperCase()}.`;
}

// Quick-check options: the learner's own language up to B1, the learned language from B2 (docs/v2/contract.md 5).
export const optionsIn = (from: LevelCode): 'native' | 'target' => (['b2', 'c1', 'c2'].includes(from) ? 'target' : 'native');

// Build 18 (Hamid, 2026-12-09, item 110): the language of everything the server writes for a practice (Kai's verdict
// and tip on Make a sentence, Kai's answers on Use it). From B1 it is always the learned language: a strong learner
// never gets their own language in a practice, whatever their chat language says (a V2 learner has none saved, and
// that read as "own language"). Below B1, and with no level known, the chat language decides as before.
// B1 is where Make a sentence starts (src/review/round.ts `practiceLadder`). The options of pick the meaning keep
// their own line, B2 (`optionsIn` above): a definition in the learned language is harder to read than Kai's one line.
export const practiceIn = (from: LevelCode | null, chatLanguage?: string | null): 'native' | 'target' => ((from && !['a0', 'a1', 'a2'].includes(from)) || chatLanguage === 'target' ? 'target' : 'native');
// The same for a profile row as the routes read it (`CardsStore.languages`). No profile, or no level in it: no level.
export const practiceOf = (p: { level?: string | null; cefr?: string | null; chatLanguage?: string | null }): 'native' | 'target' => practiceIn(p.level ? levelCode({ level: p.level as Profile['level'], cefr: p.cefr ?? null }) : null, p.chatLanguage);

// Is the app in the learner's own language? Their choice in Profile wins; with none, Brand new and Beginner read the app
// in their own language and everyone else in the learned one (docs/product.md 7.6; the app has the same rule).
export const appIsNative = (l: Pick<Learner, 'level' | 'appLanguage'>): boolean => (l.appLanguage ?? (l.level === 'brand_new' || l.level === 'beginner' ? 'native' : 'target')) === 'native';
