import { router } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { track } from '@/analytics';
import { api } from '@/auth/boot';
import { isNobody } from '@/auth/me-store';
import * as KeyStore from '@/platform/key-store';
import { getRound, onRoundChange } from '@/review/round-store';
import { tapped } from '@/widgets/tapped';

import * as device from './device';
import { localDay, planFor, PROMISE_MINUTES, reminderTemplate, reminderText, roundEnded, START, type Kept } from './rules';

// The daily word reminder (feedback item 121, docs/product.md 7.4): what the phone keeps, and when the waiting
// notifications are made again. The rules are in `rules.ts`; the phone's own calls in `device.ts`.
export const REMINDER_KEY = 'lockwords.reminder'; // listed in SECURE_KEYS, so a fresh install clears it

let kept: Kept = START;
let loaded = false;
const listeners = new Set<() => void>();
const set = (next: Kept) => {
  kept = next;
  listeners.forEach((l) => l());
};
const save = (next: Kept) => {
  set(next);
  return KeyStore.setItemAsync(REMINDER_KEY, JSON.stringify(next)).catch(() => {});
};

export async function loadKept(): Promise<Kept> {
  if (loaded) return kept;
  const text = await KeyStore.getItemAsync(REMINDER_KEY).catch(() => null);
  if (loaded) return kept; // a change came in while we read
  loaded = true;
  try {
    if (text) set({ ...START, ...(JSON.parse(text) as Partial<Kept>) });
  } catch {
    // A broken value: start again.
  }
  return kept;
}
export const getKept = () => kept;
export function useKept(): Kept {
  useEffect(() => void loadKept(), []);
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getKept, getKept);
}

// Makes the waiting notifications again from the server's words: the next 7 days, one a day. It runs when the app
// starts, when it comes to the front and after a round. Reminders off, no permission or no learner: nothing waits.
// It never throws. With no connection the phone keeps what it had, also when the app was started with none.
let running: Promise<void> = Promise.resolve();
export function syncReminders(now: () => Date = () => new Date()): Promise<void> {
  running = running.then(async () => {
    if (!device.supported) return;
    try {
      const state = await loadKept();
      if (isNobody() || !state.on || (await device.permission()) !== 'granted') return await device.cancelAll();
      const { words } = await api.fetchNotificationWords();
      // The texts are in the app's language (their own for Brand new and Beginner, the learned one above, 7.6); a day
      // takes its turn of the seven texts, with the learner's saved daily minutes, else the 2-minute promise.
      const minutes = getKept().minutes ?? PROMISE_MINUTES;
      const byCard = new Map(words.map((w) => [w.cardId, w]));
      await device.replaceAll(
        planFor(words, now(), getKept().doneDay).map((p) => {
          const day = byCard.get(p.cardId)!;
          return { ...reminderText(reminderTemplate(day.day), minutes, day), at: p.at, cardId: p.cardId };
        }),
      );
      track('notification_scheduled', { kind: 'word' });
    } catch {
      // Keep what waits.
    }
  });
  return running;
}

// b20-practice-minutes: the learner's daily minimum (onboarding, Profile). A change makes the waiting reminders again.
export async function setReminderMinutes(minutes: number): Promise<void> {
  const state = await loadKept();
  if (state.minutes === minutes) return;
  await save({ ...state, minutes });
  await syncReminders();
}

// A round was finished: it is counted (the ask needs it), and today's reminder goes away.
export async function noteRoundEnd(now = new Date()): Promise<void> {
  await save(roundEnded(await loadKept(), localDay(now)));
  await syncReminders();
}

// The learner wants the reminder (our own ask, or the Profile switch). The system asks once. 'said_no' = they just
// said no to the system's question. 'blocked' = the phone does not allow it and cannot be asked: only its Settings
// can turn it on, and the caller says so.
export async function turnOn(): Promise<'on' | 'said_no' | 'blocked'> {
  await loadKept();
  let allowed = await device.permission().catch(() => 'denied' as const);
  const asks = allowed === 'ask';
  if (asks) {
    track('notification_permission_asked');
    allowed = await device.askPermission().catch(() => 'denied' as const);
    track('notification_permission_answered', { granted: allowed === 'granted' });
  }
  if (allowed !== 'granted') {
    await save({ ...kept, asked: true, on: false });
    return asks ? 'said_no' : 'blocked';
  }
  await save({ ...kept, asked: true, on: true });
  await syncReminders();
  return 'on';
}
export async function turnOff(): Promise<void> {
  await loadKept();
  await save({ ...kept, asked: true, on: false });
  await device.cancelAll().catch(() => {});
}
// "Not now" on our own ask: we never ask again by ourselves. The system's question was not used up.
export async function notNow(): Promise<void> {
  await loadKept();
  await save({ ...kept, asked: true });
}

// Is the reminder really on? The learner wants it and the phone allows it (they can take that back in Settings).
export async function reminderOn(): Promise<boolean> {
  const state = await loadKept();
  return state.on && (await device.permission().catch(() => 'denied')) === 'granted';
}

// Delete account: nothing waits and nothing is remembered. The next learner on this phone starts new.
export async function forgetReminders(): Promise<void> {
  loaded = true;
  set(START);
  await device.cancelAll().catch(() => {});
  await KeyStore.deleteItemAsync(REMINDER_KEY).catch(() => {});
}

// Called once from the root layout, after the session is there. Returns the stop.
export function startReminders(): () => void {
  if (!device.supported) return () => {};
  device.quietInApp();
  void syncReminders();
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') void syncReminders();
  });
  // The end of a round is read from the round store (the round screen is not ours): the same round goes from
  // "walking" to its round card. A round card kept on the phone and opened again is a new list, so it is not counted twice.
  let before = getRound();
  const round = onRoundChange(() => {
    const next = getRound();
    const ended = before.phase === 'round' && next.phase === 'end' && before.items.length > 0 && next.items === before.items;
    before = next;
    if (ended) void noteRoundEnd();
  });
  // A tap on the reminder opens Review on that word, the same way as a tap on the widget (src/widgets/tapped.ts).
  const taps = device.onOpened((cardId) => {
    track('notification_opened', { kind: 'word' });
    tapped.set(cardId);
    router.navigate('/(tabs)/review');
  });
  return () => {
    app.remove();
    round();
    taps();
  };
}

// Tests only: as after a fresh start of the app.
export function resetRemindersForTests() {
  kept = START;
  loaded = false;
  running = Promise.resolve();
}
