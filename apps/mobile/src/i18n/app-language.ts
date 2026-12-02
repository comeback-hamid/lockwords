import { useEffect } from 'react';

import { useAnswers } from '@/onboarding/store';
import * as KeyStore from '@/platform/key-store';

import { getLanguage, hasLanguage, setLanguage } from './index';
import languages from './languages.json';

// Which language the app's own texts are in for a learner (docs/product.md 7.6):
// - the profile's choice (Profile → App language) wins: 'native' = their own language, 'target' = the one they learn;
// - no choice: their own language for Brand new and Beginner (A0, A1), the learned language for everyone else;
// - a language we have no file for is shown in English;
// - English until the own language and the level are both known (the first onboarding pages).

const KEY = 'lockwords.appLanguage'; // listed in SECURE_KEYS, so a fresh install clears it
const BEGINNER = ['brand_new', 'beginner'];

type Learner = { nativeLanguage?: string | null; learningLanguage?: string | null; level?: string | null; appLanguage?: 'native' | 'target' | null };

const tidy = (text: string) => text.trim().toLowerCase();
const NAMES = new Map<string, string>([['en', 'en'], ['english', 'en']]);
for (const { code, name, native } of languages) for (const known of [code, name, name.replace(/ \(.*\)$/, ''), native]) NAMES.set(tidy(known), code);

// "fa" for "fa", "Persian", "فارسی" or "fa-IR". The profile holds a code for a listed language and the typed name for any other.
export function languageCode(value: string | null | undefined): string | null {
  if (!value) return null;
  return NAMES.get(tidy(value)) ?? NAMES.get(tidy(value).split(/[-_]/)[0]) ?? null;
}

// A language's name in its own letters ("فارسی"), for the App language row. `fallback` for a language we do not list.
export function ownName(value: string | null | undefined, fallback: string): string {
  const code = languageCode(value);
  return code === 'en' ? 'English' : (languages.find((l) => l.code === code)?.native ?? fallback);
}

export const whichAppLanguage = (p: Pick<Learner, 'level' | 'appLanguage'>): 'native' | 'target' => p.appLanguage ?? (BEGINNER.includes(p.level ?? '') ? 'native' : 'target');

export function appLanguageFor(p: Learner): string {
  if (!p.nativeLanguage || !p.level) return 'en';
  const code = languageCode(whichAppLanguage(p) === 'native' ? p.nativeLanguage : p.learningLanguage);
  return code !== null && hasLanguage(code) ? code : 'en';
}

// Switches the app to this learner's language now, and keeps it for the next start.
export function applyAppLanguage(p: Learner) {
  const code = appLanguageFor(p);
  if (code !== getLanguage()) setLanguage(code);
  void KeyStore.setItemAsync(KEY, code).catch(() => {});
}

// Read once at app start (root layout), before the first screen is drawn.
export async function loadAppLanguage() {
  const code = await KeyStore.getItemAsync(KEY).catch(() => null);
  setLanguage(code && hasLanguage(code) ? code : 'en');
}

// At app start, after sign-in: the profile is the truth (it may have been changed on another phone, or this is a
// fresh install of an old account). No profile yet (onboarding not done) or no network changes nothing.
export async function syncAppLanguage(fetchProfile: () => Promise<Learner>) {
  await fetchProfile().then(applyAppLanguage, () => {});
}

// Onboarding: the answers are only in memory until the profile is saved. As soon as the learner's own language and
// level are both picked, the app switches. No answers (onboarding is over, or not started) changes nothing.
export function useOnboardingLanguage() {
  const { speaks, learning, level } = useAnswers();
  const native = speaks ? (speaks.code ?? speaks.name) : null;
  const target = learning ? (learning.code ?? learning.name) : null;
  useEffect(() => {
    if (native && level) applyAppLanguage({ nativeLanguage: native, learningLanguage: target, level });
    else if (native || target) applyAppLanguage({}); // back on the first pages: English again
  }, [native, target, level]);
}
