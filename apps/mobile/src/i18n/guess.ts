import { phoneLanguage } from '@/platform/phone-language';
import { phoneSignals, type PhoneSignals } from '@/platform/phone-signals';

import { languageCode } from './language-code';
import countries from './countries.json';
import { hasLanguage } from './index';

// The learner's language, guessed at first start (b20-language-guess, docs/product.md 7.6). Three phone signals,
// combined:
// 1. the first preferred language that is not English and has app texts ("fa", "ar", "zh-Hant");
// 2. else the language of the country that the region AND the time zone both point to (an English iPhone with region
//    Iran and time zone Asia/Tehran is Persian). One of the two alone is not enough: people travel and move;
// 3. else English. `from` says which signal gave it ('phone' also for an English phone, 'none' = no clear guess).
export type Guess = { code: string; from: 'phone' | 'region_and_time' | 'none' };

const LANGUAGE_OF: Record<string, string> = countries.countries;
const COUNTRY_OF: Record<string, string> = countries.timeZones;

export function guessLanguage({ preferred, region, timeZone }: PhoneSignals, hasTexts: (code: string) => boolean = hasLanguage): Guess {
  const codes = preferred.map((tag) => languageCode(tag));
  const own = codes.find((code) => code && code !== 'en' && hasTexts(code));
  if (own) return { code: own, from: 'phone' };
  const country = region?.toUpperCase();
  const language = country && timeZone && COUNTRY_OF[timeZone] === country ? LANGUAGE_OF[country] : undefined;
  if (language && hasTexts(language)) return { code: language, from: 'region_and_time' };
  return { code: 'en', from: codes.includes('en') ? 'phone' : 'none' };
}

// The guess on this phone. `phoneLanguage()` (the first preferred language, as before) leads the list.
export function phoneGuess(): Guess {
  const signals = phoneSignals();
  const first = phoneLanguage();
  const preferred = first && !signals.preferred.includes(first) ? [first, ...signals.preferred] : signals.preferred;
  return guessLanguage({ ...signals, preferred });
}
