import { phoneGuess } from '@/i18n/guess';
import appLanguages from '@/i18n/languages.json';

import type { LanguageChoice } from './store';

// The 13 languages on O1 and O1c (they have engine word files). The server has the same list.
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ru', name: 'Russian' },
  { code: 'ar', name: 'Arabic' },
  { code: 'fa', name: 'Persian' },
  { code: 'tr', name: 'Turkish' },
  { code: 'ja', name: 'Japanese' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ko', name: 'Korean' },
];

// "What is your mother tongue?" starts with the first-start guess picked (b20-language-guess; before: the phone's first
// language, UX review 2026-12-07, #1), when the guess came from a phone signal and is not the language being learned.
// A guessed language with app texts that is not on the list (Urdu, Dutch) is Other with its English name typed in.
export function guessChoice(learning: LanguageChoice | null): LanguageChoice | null {
  const guess = phoneGuess();
  if (guess.from === 'none') return null;
  const listed = LANGUAGES.find((l) => l.code === guess.code.split('-')[0]); // "zh" for Traditional Chinese (zh-Hant) too
  if (listed) return listed.code !== learning?.code ? { ...listed } : null;
  const name = appLanguages.find((l) => l.code === guess.code)?.name.replace(/ \(.*\)$/, '');
  if (!name || (!learning?.code && learning?.name.trim().toLowerCase() === name.toLowerCase())) return null;
  return { code: null, name };
}
