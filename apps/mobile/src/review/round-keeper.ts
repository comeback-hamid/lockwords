import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { Round, RoundItem } from '@/review/types';
import type { Done, RoundInfo } from '@/review/rounds';
import { getOpenInTab, getRound, onOpenInTabChange, onRoundChange, type Phase, type RoundEnd, type RoundSource } from '@/review/round-store';
import { itemId } from '@/review/types';
import { appNow } from '@/review/dev-clock';

// Round 3, part B (docs/v2/round-3.md): a round left in the middle opens where it was. Another tab, the app in the
// background, the app closed, the phone restarted: back on Review, the round is on screen at the next item, all day.
// The open round of the Review tab (its items and where the learner is) is kept in a file on the phone. A round that
// ends, or a new review day, forgets it. The server stays the truth: see `reopen`.

// What is kept. `day` = the review day it belongs to (a day starts at 04:00 on the phone's clock, like the server's).
// Round 4 (part A5): also the rounds that wait (`rest`), what the server said (`info`), what was done in this round
// (`log`), and where the tab is between rounds (`phase`, `end`): left on the round card, it opens on the same round card;
// left on Kai's message, on Kai's message. A file from round 3 has none of them: the round goes on as it was.
export type Kept = { day: string; source: RoundSource; items: RoundItem[]; index: number; rest?: RoundItem[]; info?: RoundInfo; log?: Done[]; phase?: Phase; end?: RoundEnd | null };

// Where it is kept: a file in the app's own folder on a phone (no size limit like the Keychain's 2 KB), the page's
// storage in a browser, memory in Jest. Every call may fail: then the round is just not kept.
export type Shelf = { read(): Promise<string | null>; write(text: string): Promise<void>; remove(): Promise<void> };
const FILE = 'open-round.json';
const WEB_KEY = 'lockwords.openRound';
const memory = (): Shelf => {
  let text: string | null = null;
  return { read: async () => text, write: async (t) => void (text = t), remove: async () => void (text = null) };
};
const fileShelf: Shelf = {
  async read() {
    const file = new File(Paths.document, FILE);
    return file.exists ? file.textSync() : null;
  },
  async write(text) {
    const file = new File(Paths.document, FILE);
    if (!file.exists) file.create();
    await file.write(text);
  },
  async remove() {
    const file = new File(Paths.document, FILE);
    if (file.exists) file.delete();
  },
};
const webShelf: Shelf = {
  read: async () => (typeof window === 'undefined' ? null : window.localStorage.getItem(WEB_KEY)),
  write: async (text) => void (typeof window !== 'undefined' && window.localStorage.setItem(WEB_KEY, text)),
  remove: async () => void (typeof window !== 'undefined' && window.localStorage.removeItem(WEB_KEY)),
};
let shelf: Shelf = process.env.NODE_ENV === 'test' ? memory() : Platform.OS === 'web' ? webShelf : fileShelf;
// Tests only.
export function setShelf(next: Shelf) {
  shelf = next;
}

const DAY_START_HOUR = 4;
const pad = (n: number) => String(n).padStart(2, '0');
// The review day of a moment on the phone's clock: its date, 4 hours earlier ("YYYY-MM-DD").
export function reviewDayOf(now: Date): string {
  const shifted = new Date(now.getTime() - DAY_START_HOUR * 3_600_000);
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`;
}
let clock = appNow; // the phone's time (a dev build on the local stack: moved like the server's, dev-clock.ts)
// Tests only.
export function setKeeperClock(now: () => Date) {
  clock = now;
}

// Writes run one after another, so an older write never lands after a newer one.
let queue: Promise<unknown> = Promise.resolve();
const run = (work: () => Promise<unknown>) => (queue = queue.then(work).catch(() => {}));
const forget = () => run(() => shelf.remove());

// Keeps the round while it is open in the Review tab: with items left, or between rounds (the round card, Kai's
// message, the widget card). Forgets it when the day's rounds are over or it leaves the tab.
let wasOpen = false;
function onChange() {
  const open = getOpenInTab();
  const { items, index, source, rest, info, log, phase, end } = getRound();
  const left = index < items.length || phase !== 'round';
  if (open && left) {
    const kept: Kept = { day: reviewDayOf(clock()), source, items, index, rest, info, log, phase, end };
    const text = JSON.stringify(kept);
    run(() => shelf.write(text));
  } else if (wasOpen || !items.length) forget(); // ended, closed, or emptied (Delete account)
  wasOpen = open && left;
}
let started = false;
// Called once by the Review tab. Listens to the round from then on.
export function startKeeping() {
  if (started) return;
  started = true;
  onRoundChange(onChange);
  onOpenInTabChange(onChange);
}

export async function readKept(): Promise<Kept | null> {
  await queue;
  try {
    const text = await shelf.read();
    if (!text) return null;
    const kept = JSON.parse(text) as Kept;
    if (kept.day !== reviewDayOf(clock()) || !Array.isArray(kept.items)) {
      void forget(); // yesterday's round: today a new round starts
      return null;
    }
    return kept;
  } catch {
    return null;
  }
}

// The kept round, made true with what the server has now. The items already done stay as they were (the bar and the
// counter go on from there). Of the items still to do, those the server no longer has are left out (a removed word, a
// word swiped on another phone), and the others come as the server sends them now. Items the server has that are not
// among them (words made meanwhile, a word whose swipe never reached the server) join at the end.
// null = nothing to open: the kept round has no item left that the server still has.
// Round 4: the same for the rounds that wait (`rest`): the round on screen is made true first, and what is left after
// it (with the server's other items) waits. When none of the round's own items is left, the next piece opens.
export function reopen(kept: Kept, server: Round): { items: RoundItem[]; index: number; rest: RoundItem[] } | null {
  const index = Math.min(kept.index, kept.items.length);
  const now = new Map(server.items.map((i) => [itemId(i), i]));
  const alive = (list: RoundItem[]) =>
    list.flatMap((i) => {
      const fresh = now.get(itemId(i));
      return fresh ? [fresh] : [];
    });
  const left = alive(kept.items.slice(index));
  const waiting = alive(kept.rest ?? []);
  if (!left.length && !waiting.length) return null;
  const have = new Set([...left, ...waiting].map(itemId));
  const added = server.items.filter((i) => !have.has(itemId(i)));
  if (!left.length) return { items: [...waiting, ...added], index: 0, rest: [] };
  return { items: [...kept.items.slice(0, index), ...left], index, rest: [...waiting, ...added] };
}

// Tests only: forget everything this module holds.
export function resetKeeper() {
  queue = Promise.resolve();
  wasOpen = false;
  if (process.env.NODE_ENV === 'test') shelf = memory();
}
