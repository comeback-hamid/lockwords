import { useSyncExternalStore } from 'react';

import * as SecureStore from '@/platform/key-store';

// The learner said yes to sharing what they write and say with the AI companies that write Kai's answers, the plan and
// the cards (Hamid, 2026-12-15; Apple's review rule 5.1.2(i): say who gets the data and ask first). Asked once, before
// the first page that saves anything about the learner (src/app/ai-permission.tsx). A learner who finished onboarding
// without it is asked when the tabs open.
export const AI_PERMISSION_KEY = 'lockwords.aiPermission'; // listed in SECURE_KEYS: a fresh install, Log out and Delete account ask again

// null = not read yet.
let agreed: boolean | null = null;
const listeners = new Set<() => void>();
const set = (next: boolean) => {
  agreed = next;
  listeners.forEach((l) => l());
};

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
export function useAiPermission() {
  return useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => agreed, () => agreed);
}
