import { askJson, list, obj, str, STRONG_MODEL, type Fetch } from '../plan/model.js';
import { onboardingPrompt, type OnboardingKai } from './onboarding.js';

// The real Kai of the onboarding chat: the strongest model (docs/product.md 7.1 step 7), one call per turn.
// The learner waits behind Kai's typing dots, so: low effort and a short answer.
const TIMEOUT_MS = 25_000;
const line = obj({ text: str, translation: str });
const SCHEMA = obj({
  lines: list(line),
  options: list(line),
  done: { type: 'boolean' },
  answers: obj({ occupation: str, goal: str, targetDate: str, targetNote: str, firstWords: str }),
});

export function claudeOnboardingKai(apiKey: string, fetchFn: Fetch = fetch): OnboardingKai {
  return {
    next: (input) => {
      const { system, prompt } = onboardingPrompt(input);
      return askJson({ apiKey, fetchFn, model: STRONG_MODEL, system, prompt, schema: SCHEMA, maxTokens: 1500, timeoutMs: TIMEOUT_MS, effort: 'low' });
    },
  };
}
