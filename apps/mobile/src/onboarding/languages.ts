import { languageCode } from '@/i18n/app-language';
import { phoneLanguage } from '@/platform/phone-language';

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

// "What language do you speak?" starts with the phone's language picked (UX review 2026-12-07, #1), when it is one of
// the listed languages and not the one being learned.
export function phoneChoice(learning: LanguageChoice | null): LanguageChoice | null {
  const code = languageCode(phoneLanguage())?.split('-')[0]; // "zh" for a phone in Traditional Chinese (zh-Hant) too
  const listed = LANGUAGES.find((l) => l.code === code);
  return listed && listed.code !== learning?.code ? { ...listed } : null;
}
