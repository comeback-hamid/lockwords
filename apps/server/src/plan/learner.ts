import type { Profile } from '../onboarding/profile.js';
import type { LevelCode } from './template.js';

// What the plan knows about a learner: the profile and the answers from the onboarding chat (docs/v2/contract.md 1).
export type Learner = Pick<Profile, 'learningLanguage' | 'nativeLanguage' | 'level' | 'knownWords' | 'cefr' | 'goal' | 'goalOther'> & {
  exam: string | null;
  wordsPerDay: number;
  name: string | null;
  occupation: string | null;
  targetDate: string | null;
  targetNote: string | null;
  firstWords: string | null;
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
