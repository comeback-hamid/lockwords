import { useEffect } from 'react';

import { useAnswers } from '@/onboarding/store';
import * as KeyStore from '@/platform/key-store';
import { phoneLanguage } from '@/platform/phone-language';

import { getLanguage, hasLanguage, setLanguage } from './index';
import languages from './languages.json';

// Which language the app's own texts are in for a learner (docs/product.md 7.6):
// - the profile's choice (Profile → App language) wins: 'native' = their own language, 'target' = the one they learn;
// - no choice: their own language for Brand new and Beginner (A0, A1), the learned language for everyone else;
// - a language we have no file for is shown in English;
// - before the level is known (the first onboarding pages): the own language once it is picked, else the phone's
//   language, else English (UX review 2026-12-07, #1: a Persian beginner saw six English pages first).

const KEY = 'lockwords.appLanguage'; // listed in SECURE_KEYS, so a fresh install clears it
const OWN_KEY = 'lockwords.appLanguageOwn'; // '1' = the app is in the learner's own language (also in SECURE_KEYS)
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

const withFile = (value: string | null | undefined) => {
  const code = languageCode(value);
  return code !== null && hasLanguage(code) ? code : null;
};

export function appLanguageFor(p: Learner): string {
  if (!p.nativeLanguage || !p.level) return withFile(p.nativeLanguage) ?? withFile(phoneLanguage()) ?? 'en';
  const code = languageCode(whichAppLanguage(p) === 'native' ? p.nativeLanguage : p.learningLanguage);
  return code !== null && hasLanguage(code) ? code : 'en';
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
  setLanguage(code && hasLanguage(code) ? code : appLanguageFor({})); // nothing kept: a fresh install, the phone's language
}

// At app start, after sign-in: the profile is the truth (it may have been changed on another phone, or this is a
// fresh install of an old account). No profile yet (onboarding not done) or no network changes nothing.
export async function syncAppLanguage(fetchProfile: () => Promise<Learner>) {
  await fetchProfile().then(applyAppLanguage, () => {});
}

// Onboarding: the answers are only in memory until the profile is saved. The app switches to the learner's own language
// as soon as it is picked, and follows the level once that is picked. No answers (onboarding is over, or not started)
// changes nothing.
export function useOnboardingLanguage() {
  const { speaks, learning, level } = useAnswers();
  const native = speaks ? (speaks.code ?? speaks.name) : null;
  const target = learning ? (learning.code ?? learning.name) : null;
  useEffect(() => {
    if (native || target) applyAppLanguage({ nativeLanguage: native, learningLanguage: target, level });
  }, [native, target, level]);
}
