import { useEffect } from 'react';

import { track } from '@/analytics';
import { useAnswers } from '@/onboarding/store';
import * as KeyStore from '@/platform/key-store';
import { phoneLanguage } from '@/platform/phone-language';

import { phoneGuess } from './guess';
import { getLanguage, hasLanguage, setLanguage } from './index';
import languages from './languages.json';

// Which language the app's own texts are in for a learner (docs/product.md 7.6):
// - the profile's choice (Profile → App language) wins: 'native' = their own language, 'target' = the one they learn;
// - no choice: their own language for Brand new and Beginner (A0, A1), the learned language for everyone else;
// - a language we have no file for is shown in English;
// - Chinese has two files: "zh" (Simplified) and "zh-Hant" (Traditional, as written in Taiwan). A learner who says
//   "Traditional Chinese" gets zh-Hant. The list of onboarding has one "Chinese", so for that one the phone decides:
//   a phone set to Taiwan, Hong Kong, Macau or to Traditional Chinese gets zh-Hant, every other phone Simplified;
// - before the learner chose (the first onboarding pages, and the level page): the own language once it is picked,
//   else our guess from the phone (./guess.ts: preferred languages, then region + time zone, else English;
//   b20-language-guess). The page after the level ("Keep going in Persian?") then decides.

const KEY = 'lockwords.appLanguage'; // listed in SECURE_KEYS, so a fresh install clears it
const OWN_KEY = 'lockwords.appLanguageOwn'; // '1' = the app is in the learner's own language (also in SECURE_KEYS)
const BEGINNER = ['brand_new', 'beginner'];

type Learner = { nativeLanguage?: string | null; learningLanguage?: string | null; level?: string | null; appLanguage?: 'native' | 'target' | null };

const tidy = (text: string) => text.trim().toLowerCase().replace(/_/g, '-');
const NAMES = new Map<string, string>([['en', 'en'], ['english', 'en']]);
for (const { code, name, native } of languages) for (const known of [code, name, name.replace(/ \(.*\)$/, ''), native]) NAMES.set(tidy(known), code);
// Other names people and phones use. "iw" is the old code for Hebrew that some Android phones still report.
const ALSO: [string, string][] = [['iw', 'he'], ['bahasa malaysia', 'ms'], ['mandarin', 'zh'], ['中文', 'zh'], ['simplified chinese', 'zh'], ['chinese (traditional)', 'zh-Hant'], ['繁体中文', 'zh-Hant'], ['正體中文', 'zh-Hant']];
for (const [known, code] of ALSO) NAMES.set(known, code);

// A Chinese code with more parts says the writing: by its script ("zh-Hant-HK", "zh-Hans-CN") or, with no script,
// by its place (Taiwan, Hong Kong and Macau write Traditional Chinese).
function chineseCode(tag: string): string | null {
  const [language, ...parts] = tag.split('-');
  if (language !== 'zh' || parts.length === 0) return null;
  if (parts.includes('hans')) return 'zh';
  return parts.some((part) => ['hant', 'tw', 'hk', 'mo'].includes(part)) ? 'zh-Hant' : 'zh';
}

// "fa" for "fa", "Persian", "فارسی" or "fa-IR". The profile holds a code for a listed language and the typed name for any other.
export function languageCode(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = tidy(value);
  return NAMES.get(text) ?? chineseCode(text) ?? NAMES.get(text.split('-')[0]) ?? null;
}

// The code of the texts this learner reads for a language. The same as `languageCode`, but for the one "Chinese" of
// the onboarding list (a profile holds "zh" for it) the phone says which writing it is. A learner who said
// "Simplified Chinese" or "Traditional Chinese" themselves keeps that.
const JUST_CHINESE = ['zh', 'chinese', 'mandarin', '中文'];
export function textCode(value: string | null | undefined): string | null {
  const code = languageCode(value);
  return code === 'zh' && JUST_CHINESE.includes(tidy(value ?? '')) && languageCode(phoneLanguage()) === 'zh-Hant' ? 'zh-Hant' : code;
}

// A language's name in its own letters ("فارسی"), for the App language row. `fallback` for a language we do not list.
export function ownName(value: string | null | undefined, fallback: string): string {
  const code = textCode(value);
  return code === 'en' ? 'English' : (languages.find((l) => l.code === code)?.native ?? fallback);
}

export const whichAppLanguage = (p: Pick<Learner, 'level' | 'appLanguage'>): 'native' | 'target' => p.appLanguage ?? (BEGINNER.includes(p.level ?? '') ? 'native' : 'target');

// The code of a language's texts when we have them ("he", "zh-Hant"), else null.
export const withFile = (value: string | null | undefined) => {
  const code = textCode(value);
  return code !== null && hasLanguage(code) ? code : null;
};

export function appLanguageFor(p: Learner): string {
  if (!p.nativeLanguage || !p.level) return withFile(p.nativeLanguage) ?? withFile(phoneGuess().code) ?? 'en';
  return withFile(whichAppLanguage(p) === 'native' ? p.nativeLanguage : p.learningLanguage) ?? 'en';
}

// Switches the app to this learner's language now, and keeps it for the next start.
export function applyAppLanguage(p: Learner) {
  const code = appLanguageFor(p);
  const isOwn = !!p.nativeLanguage && !!p.level && whichAppLanguage(p) === 'native';
  const changed = code !== getLanguage() || isOwn !== own;
  own = isOwn;
  if (changed) setLanguage(code); // also draws every screen again when only the deck names change
  void KeyStore.setItemAsync(KEY, code).catch(() => {});
  void KeyStore.setItemAsync(OWN_KEY, isOwn ? '1' : '0').catch(() => {});
}

// Is the app in the learner's own language? Decided by the learner (their choice or their level), not by the files we
// have: a learner whose own language has no app texts sees English buttons, and still reads deck names in their language.
let own = false;
export const appIsOwnLanguage = () => own;

// The name of a deck on the screen (docs/product.md 7.6): its translation while the app is in the learner's own
// language, its name in the learned language otherwise, and whenever the deck has no translation yet.
export const shownTitle = (deck: { title: string; titleTranslation?: string | null }): string => (own && deck.titleTranslation?.trim() ? deck.titleTranslation : deck.title);

// Read once at app start (root layout), before the first screen is drawn.
export async function loadAppLanguage() {
  const [code, isOwn] = await Promise.all([KeyStore.getItemAsync(KEY).catch(() => null), KeyStore.getItemAsync(OWN_KEY).catch(() => null)]);
  own = isOwn === '1';
  if (code && hasLanguage(code)) return setLanguage(code);
  // Nothing kept: a fresh install (or a kept language we no longer have). The guess, before the first screen is drawn.
  const guess = phoneGuess();
  setLanguage(hasLanguage(guess.code) ? guess.code : 'en');
  if (!code) track('onboarding_language_guess', { guess: guess.code, from: guess.from });
}

// At app start, after sign-in: the profile is the truth (it may have been changed on another phone, or this is a
// fresh install of an old account). No profile yet (onboarding not done) or no network changes nothing.
export async function syncAppLanguage(fetchProfile: () => Promise<Learner>) {
  await fetchProfile().then(applyAppLanguage, () => {});
}

// Onboarding: the answers are only in memory until the profile is saved. The app switches to the learner's own language
// as soon as it is picked. After the level it waits for the learner's choice on the next page ("Keep going in
// Persian?", b20) and then follows it; when that page is skipped (a language with no app texts) it follows the level
// as before. No answers (onboarding is over, or not started) changes nothing.
export function useOnboardingLanguage() {
  const { speaks, learning, level, appLanguage } = useAnswers();
  const native = speaks ? (speaks.code ?? speaks.name) : null;
  const target = learning ? (learning.code ?? learning.name) : null;
  const asked = !!withFile(native) && !!withFile(target);
  const decided = asked ? (appLanguage ? level : null) : level;
  useEffect(() => {
    if (native || target) applyAppLanguage({ nativeLanguage: native, learningLanguage: target, level: decided, appLanguage });
  }, [native, target, decided, appLanguage]);
}
