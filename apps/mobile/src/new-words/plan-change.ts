import type { KaiChoice } from '@/api/client';

import type { Line } from './chat';

// Small rules of the plan change in the Kai chat (V2, Figma K1 and K5) that are not screen code.

// With the translation switch on a tap option shows only in the learner's own language; with it off, in the
// language they learn (docs/product.md 7.6). One line, never both.
export const optionLabel = (c: KaiChoice, translationOn: boolean) => (translationOn && c.translation ? c.translation : c.text);
// An older server sends only the texts.
export const asChoices = (choices: KaiChoice[] | undefined, options: string[]): KaiChoice[] => choices ?? options.map((text) => ({ text, translation: null, action: null }));

// A plan change Kai started and has not spoken about yet (also after a restart): the newest one. null = none.
export function pendingChange(all: Line[], told: ReadonlySet<string>): string | null {
  for (const l of [...all].reverse()) if (l.planChange) return l.planChange.told || told.has(l.planChange.id) ? null : l.planChange.id;
  return null;
}

// The card names at most three decks, then "…".
export const SHOWN_TITLES = 3;
export const titleList = (titles: string[]) => `${titles.slice(0, SHOWN_TITLES).join(', ')}${titles.length > SHOWN_TITLES ? '…' : ''}`;

// The change runs on the server for about a minute. The chat asks how it is doing, then lets Kai speak.
export const CHANGE_POLL_MS = 2000;
export const CHANGE_WAIT_MS = 6 * 60 * 1000; // longer than this and the wait ends; Kai speaks when the chat opens next
export const CHANGE_MISSES = 5; // calls in a row that did not get through
