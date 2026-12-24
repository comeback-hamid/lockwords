import { useSyncExternalStore } from 'react';

import { backend } from '@/config/backend';
import * as SecureStore from '@/platform/key-store';

// The learner said yes to sharing what they write and say with the AI companies that write Kai's answers, the plan and
// the cards (Hamid, 2026-12-15; Apple's review rule 5.1.2(i): say who gets the data and ask first). Asked once, before
// the first page that saves anything about the learner (src/app/ai-permission.tsx). A learner who finished onboarding
// without it is asked when the tabs open.
// The server can hide the page (AI_PERMISSION_PAGE=off, Hamid 2026-12-15). Hidden is not a yes: nothing is saved, so
// when the page is shown again, a learner who never said yes is asked at the next start.
export const AI_PERMISSION_KEY = 'lockwords.aiPermission'; // listed in SECURE_KEYS: a fresh install, Log out and Delete account ask again

export const AI_PAGE_KEY = 'lockwords.aiPage'; // the server's last answer, for a start with no connection
const WAIT_MS = 2500;

// null = not read yet.
let agreed: boolean | null = null;
// Does the server want the page? null = asked, no answer yet. The page shows unless the server says no.
let page: boolean | null = true;
const listeners = new Set<() => void>();
const set = (next: boolean) => {
  agreed = next;
  listeners.forEach((l) => l());
};

const setPage = (next: boolean | null) => {
  page = next;
  listeners.forEach((l) => l());
};

// The app stops waiting after WAIT_MS, but the question stays open: on a slow connection the answer took longer than
// that, and a hidden page was shown (seen on Android, 2026-12-24). A late answer still counts.
const GIVE_UP_MS = 20_000;
let answered = false;
let asking: Promise<void> | null = null;
async function ask() {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), GIVE_UP_MS);
  try {
    const res = await fetch(`${backend.apiUrl}/app-settings`, { signal: stop.signal });
    const { aiPermission } = (await res.json()) as { aiPermission?: unknown };
    if (!res.ok || typeof aiPermission !== 'boolean') return;
    answered = true;
    setPage(aiPermission);
    await SecureStore.setItemAsync(AI_PAGE_KEY, aiPermission ? 'on' : 'off').catch(() => {});
  } catch {
    // no connection: the last answer counts, and "Would you pay" asks again
  } finally {
    clearTimeout(timer);
    asking = null;
  }
}

// Asked at every app start (src/app/_layout.tsx), with no login: a new learner has none yet. Never throws.
export async function loadAiPage() {
  answered = false;
  setPage(null);
  asking = ask();
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([asking, new Promise<void>((done) => (timer = setTimeout(done, WAIT_MS)))]);
  clearTimeout(timer);
  if (answered) return;
  const last = await SecureStore.getItemAsync(AI_PAGE_KEY).catch(() => null);
  if (!answered) setPage(last !== 'off');
}
// The page before it in onboarding: no answer yet (the app was opened with no connection) = ask again.
export function askAiPageAgain() {
  if (!answered && !asking && page !== null) asking = ask();
}
export const aiPageHidden = () => page === false;

export async function loadAiPermission() {
  try {
    set((await SecureStore.getItemAsync(AI_PERMISSION_KEY)) === '1');
  } catch {
    set(false);
  }
}
export async function agreeToAi() {
  set(true); // the learner said it: a phone that cannot save asks again at the next start
  await SecureStore.setItemAsync(AI_PERMISSION_KEY, '1').catch(() => {});
}
// Delete account and Log out: this phone has a new learner. The saved key is removed by the caller.
export const forgetAiPermission = () => set(false);
// May the app go on? true = the learner said yes, or the server hides the page. false = ask. null = not known yet.
const mayGoOn = () => (agreed !== false ? agreed : page === null ? null : !page);
export function useAiPermission() {
  return useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), mayGoOn, mayGoOn);
}
