import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { api } from '@/auth/boot';
import { languageCode } from '@/new-words/chat';

// The translation switch of every Kai chat (onboarding, the Kai tab, Kai's message, Use it): one saved choice, one
// behavior. On: each Kai line that is not in the learner's own language shows that line in their language under a divider.
// `ownLanguage`: a chat that already knows the learner's language (Use it) shows the switch at once and reads the
// saved choice by itself. A chat that loads it with its messages (the Kai tab) calls `start` instead.
// `startOn`: the V2 onboarding chat. A new learner has no saved choice yet, so the switch starts by the level
// (on for A0 and A1, docs/product.md 7.6) and nothing is read. A tap is saved as in every chat.
// Batch 0 (L42, 2026-12-08): the value is kept once, in memory, for every screen. Each chat had its own copy, so a
// change on Profile or in Kai's message did not reach the Kai tab, which stays open under the other screens.
let shared: boolean | null = null; // null = not known yet
const listeners = new Set<() => void>();

// The switch is now `on` (read from the server, or changed on any screen). Profile calls it after its own save.
export function rememberTranslation(on: boolean | null) {
  if (shared === on) return;
  shared = on;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const snapshot = () => shared;

export function useTranslation(ownLanguage?: string | null, startOn?: boolean) {
  // The onboarding chat starts by the level, whatever another screen read before.
  useState(() => {
    if (startOn !== undefined) shared = startOn;
    return null;
  });
  const on = useSyncExternalStore(subscribe, snapshot, snapshot) ?? startOn ?? true;
  const [code, setCode] = useState(() => languageCode(ownLanguage ?? null));
  const start = useCallback((value: boolean, nativeLanguage: string | null) => {
    rememberTranslation(value);
    setCode(languageCode(nativeLanguage));
  }, []);

  const known = !!ownLanguage && startOn === undefined;
  useEffect(() => {
    if (!known) return;
    let live = true;
    // The saved choice (or the level's default). A failed read keeps what is known (on when nothing is).
    Promise.resolve()
      .then(() => api.fetchKaiChat())
      .then(
        (chat) => live && rememberTranslation(chat.translationOn),
        () => {},
      );
    return () => {
      live = false;
    };
  }, [known]);

  const toggle = () => {
    const next = !on;
    rememberTranslation(next);
    Promise.resolve()
      .then(() => api.setKaiTranslation(next))
      .catch(() => rememberTranslation(!next)); // not saved: switch back
  };
  return { on, code, start, toggle };
}
