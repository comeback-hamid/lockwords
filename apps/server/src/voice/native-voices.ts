import { isTraditionalChinese, listedLanguage } from '../onboarding/languages.js';

// One native ElevenLabs voice per language (Hamid, 2026-12-15: "a voice that default is english, we can use german voice
// for germany, spanish for spanish"). A voice says words of another language with its own accent: Theo, a German voice,
// said the English "name" as the German "Name", although the language code was sent.
// All are Voice Library voices by native speakers, made for teaching: clear and calm, with 730 days' notice or more
// before they can go. Using one for the first time adds it to the account's "My voices" (docs/elevenlabs.md).
export const GERMAN_VOICE = 'TIKjTeWOFujJEvXK1qIU'; // Theo Teacher – Clear & Trustworthy
export const NATIVE_VOICES: Record<string, string> = {
  en: '86X949t0MXIzJxICJiaV', // David – The Patient Teacher (American). Also the default for any other language.
  es: 'jUzQhbFtXaz1IwDyMfJr', // Arturo – Tutoring (neutral Latin American)
  fr: '69ujSsYIBOGW4duCBBSW', // Bastien – Calm & Clear French Teacher
  de: GERMAN_VOICE,
  it: 'wNIMZNAVa95a3UpgwWJr', // Giulio – Calm & Authoritative
  pt: '3ULAAai0IVN00DTWA6vF', // Henrique – Clear and Knowledgeable (Brazilian)
  ru: 'C1Jbh3J5Tp1r1TyKaVSY', // Egor T – Calm, Natural & Clear
  ar: 'yWlcn6UrhdrwgQ43EFpA', // Huseyin (Modern Standard Arabic)
  fa: 'RBEKbcQ62sKk2tsmPsAU', // Sara – Neutral Persian Female (Tehrani)
  tr: '8Ib8z5G3HsPoS0fL4hZt', // Yunus – Clear, Calm, Restful
  ja: 'q8cp9JQqy6GFXuBF1pfC', // Keiichiro – Calm Japanese Teacher
  zh: 'G7hYRdg2L7YRMnIuBwxY', // Henry – Clear & Professional Mandarin
  ko: 'sqVhTFppANMZhAtdJ0qs', // Noyugi – Calm Korean Teacher
};
export const DEFAULT_VOICE = NATIVE_VOICES.en!;

// The two- or three-letter code of a learner's language: a code ("zh-Hant" → "zh") or a listed language typed as a
// name ("english", "فارسی"). undefined = another typed-in name: the model reads the language from the text.
export function languageCode(language: string): string | undefined {
  const name = language.trim().toLowerCase();
  if (isTraditionalChinese(name)) return 'zh';
  const listed = listedLanguage(name)?.code ?? (name === 'فارسی' || name === 'farsi' ? 'fa' : undefined);
  return listed ?? /^[a-z]{2,3}(?:[-_][a-z0-9]+)*$/.exec(name)?.[0].split(/[-_]/)[0];
}

// The voice that says a language. `fallback` (ELEVENLABS_VOICE_ID) takes the place of the English default only: a
// language with its own native voice keeps it.
export function voiceFor(language: string, fallback: string = DEFAULT_VOICE): string {
  const code = languageCode(language);
  return (code && code !== 'en' ? NATIVE_VOICES[code] : undefined) ?? fallback;
}
