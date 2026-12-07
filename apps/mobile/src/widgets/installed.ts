import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { api } from '@/auth/boot';
import { getMe } from '@/auth/me-store';
import * as store from '@/platform/key-store';

// Which Lockwords widgets are on the phone (openspec widget-added-check). iOS answers through our own native code
// (modules/lockwords-widget/ios). null = unknown: iOS gave no answer, or not asked yet. Android and the web: always null.
export type Installed = { lock: boolean; home: boolean } | null;
type Native = { installed(): Promise<Installed> };
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('LockwordsWidgetInfo') : null; // null in a browser

export const TOLD_KEY = 'lockwords.widgetTold'; // the learner id the server was told about; listed in SECURE_KEYS

let installed: Installed = null;
const listeners = new Set<() => void>();
function set(next: Installed) {
  installed = next;
  listeners.forEach((l) => l());
}
export const getInstalled = () => installed;
export function useInstalledWidgets(): Installed {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => installed, () => installed);
}

// Dev builds only: Maestro cannot add a real widget, so a dev address fakes iOS's answer. undefined = ask iOS.
let fake: Installed | undefined;
export function setFakeInstalled(next: Installed | undefined) {
  fake = next;
}

async function ask(): Promise<Installed> {
  if (fake !== undefined) return fake;
  try {
    return (await native?.installed()) ?? null;
  } catch {
    return null;
  }
}

// Runs when the app starts and when it comes back to the front. Never throws, never shows an error.
// The first time a widget is found, the server is told (the widget card on Review home then stays closed).
export async function checkWidgets(): Promise<Installed> {
  const found = await ask();
  set(found);
  const me = getMe();
  if (!found || !me || !(found.lock || found.home)) return found;
  try {
    if ((await store.getItemAsync(TOLD_KEY)) === me.id) return found;
    await api.widgetAdded([...(found.lock ? ['lock' as const] : []), ...(found.home ? ['home' as const] : [])]);
    await store.setItemAsync(TOLD_KEY, me.id);
  } catch {
    // Tried again the next time the app comes to the front.
  }
  return found;
}
