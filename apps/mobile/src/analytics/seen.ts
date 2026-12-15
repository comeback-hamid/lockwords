import { t } from '@/i18n';
import { infoParts, type WordInfo } from '@/review/word-info';

import { track, type EventName, type Track } from './index';

// The word info line on the card back (2026-12-14): said once per card per app run, so a card flipped again, or the
// same word later in the session, is not counted twice. The line's parts are counted, never their words.
const seen = new Set<string>();

export function noteWordInfoSeen(cardId: string, info: WordInfo | null | undefined) {
  if (seen.has(cardId)) return;
  const parts = infoParts(info, t).length;
  if (parts === 0) return;
  seen.add(cardId);
  track('word_info_seen', { card_id: cardId, parts, level: info?.level && /^[ABC][12]$/.test(info.level) ? info.level : null });
}

export function forgetWordInfoSeen() {
  seen.clear();
}

// After onboarding the tabs are mounted twice for a while (the copy from the app's start is still under the new one), so
// a moment both copies see came as two events 0 or 1 ms apart (every pair in the real data, 2026-12-15). The same event with the
// same properties within this time is one moment.
const COPIES_MS = 50;
const last = new Map<string, number>();
export const trackOneCopy = ((event: EventName, ...props: unknown[]) => {
  const key = `${event}:${JSON.stringify(props[0] ?? null)}`;
  const now = Date.now();
  const before = last.get(key);
  if (before !== undefined && now - before < COPIES_MS) return;
  last.set(key, now);
  (track as (event: string, ...props: unknown[]) => void)(event, ...props);
}) as Track;

export const forgetCopies = () => last.clear();
