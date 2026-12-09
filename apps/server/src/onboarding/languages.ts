// The 13 languages with engine word files (docs/vocab-engine.md). O1 and O1c list them; the app has the same list.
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
] as const;

const norm = (s: string) => s.trim().toLowerCase();

// A listed language by its English name or code, case and outer spaces ignored.
export const listedLanguage = (text: string) => LANGUAGES.find((l) => norm(l.name) === norm(text) || l.code === norm(text));

// Traditional Chinese (2026-12-09). The list has one "Chinese", and the app has its own texts in Simplified ("zh") and
// in Traditional Chinese ("zh-Hant"). A learner who types Traditional Chinese keeps that name, like any typed language:
// the app then shows its Traditional texts, and the model writes meanings and translations in it.
export const TRADITIONAL_CHINESE = { code: 'zh-Hant', name: 'Traditional Chinese' } as const;
const TRADITIONAL = ['traditional chinese', 'chinese (traditional)', 'chinese traditional', 'zh-hant', 'zh-tw', 'zh-hk', 'zh-mo', '繁體中文', '繁体中文', '正體中文', '繁體字', '繁中'];
export const isTraditionalChinese = (text: string) => TRADITIONAL.includes(norm(text).replace(/_/g, '-'));
