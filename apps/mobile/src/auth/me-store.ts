import { useSyncExternalStore } from 'react';

import type { Me } from '@/api/client';

// Who the server says we are. Null until the first /v1/me answer.
let me: Me | null = null;
let unreached = false;
const listeners = new Set<() => void>();

// `unreached`: the app started with no connection (or the server was down), so we could not ask who the learner is.
export function setMe(next: Me | null, opts: { unreached?: boolean } = {}) {
  me = next;
  unreached = next === null && opts.unreached === true;
  listeners.forEach((l) => l());
}

export function useMe() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => me,
    () => me,
  );
}

export const getMe = () => me;
// No learner on this phone. Not the same as "we could not ask" (`unreached`).
export const isNobody = () => me === null && !unreached;
// Not a screen: told of every change. Returns the stop.
export function onMe(listener: (me: Me | null) => void): () => void {
  const l = () => listener(me);
  listeners.add(l);
  return () => void listeners.delete(l);
}
