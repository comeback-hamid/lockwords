import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { Deck, Plan } from '@/api/client';

// Build 12 feedback, item 105 (Hamid, 2026-12-09: "small loading spinners still show, for example when opening the
// Decks tab"): the plan and the decks are read ahead and kept in memory, so the Decks tab and a deck page draw at once
// with what was read last, and read again in the background. Nothing is kept on the phone's disk.
// - `preloadPlan()`: the tabs call it when they show and when the app comes to the front. It also reads the first decks
//   of the plan, the ones a learner opens first.
// - `keptPlan()` / `keepPlan()`: the Decks tab starts from the kept plan and keeps every plan it reads or changes.
// - `keptDeck()` / `keepDeck()`: the same for one deck's words.
// Delete account forgets all of it (`forgetPlan`). Tests reset it for every test (`jest.setup.tsx`); the caller hands
// over the server calls.
// Tab loading fix (Hamid, 2026-12-14: testers saw "Loading" on My plan): the plan is also kept in a file on the phone
// (`plan.json`; the page's storage on the web; memory in Jest), so after a new start of the app the tab draws the last
// plan at once and reads the new one in the background. Decks stay in memory only.
const DECKS_AHEAD = 3;

// Where the plan is kept between starts. Every call may fail: then it is just not kept.
export type PlanShelf = { read(): Promise<string | null>; write(text: string): Promise<void>; remove(): Promise<void> };
const FILE = 'plan.json';
const WEB_KEY = 'lockwords.plan';
const memoryShelf = (): PlanShelf => {
  let text: string | null = null;
  return { read: async () => text, write: async (t) => void (text = t), remove: async () => void (text = null) };
};
const fileShelf: PlanShelf = {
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
const webShelf: PlanShelf = {
  read: async () => (typeof window === 'undefined' ? null : window.localStorage.getItem(WEB_KEY)),
  write: async (text) => void (typeof window !== 'undefined' && window.localStorage.setItem(WEB_KEY, text)),
  remove: async () => void (typeof window !== 'undefined' && window.localStorage.removeItem(WEB_KEY)),
};
let shelf: PlanShelf = process.env.NODE_ENV === 'test' ? memoryShelf() : Platform.OS === 'web' ? webShelf : fileShelf;
// Tests only.
export function setPlanShelf(next: PlanShelf) {
  shelf = next;
}
// Writes go one after another, so an older plan never lands after a newer one.
let writes: Promise<void> = Promise.resolve();
const store = (next: Plan | null) => {
  writes = writes.then(() => (next ? shelf.write(JSON.stringify(next)) : shelf.remove())).catch(() => {});
};

// undefined = never read; null = the server has no plan for this learner.
let plan: Plan | null | undefined;
const decks = new Map<string, Deck>();
let running: Promise<void> | null = null;
// A read still on its way when everything is forgotten is not kept.
let generation = 0;

export const keptPlan = () => plan;
export function keepPlan(next: Plan | null) {
  if (next === plan) return;
  plan = next;
  store(next);
}
// After a new start of the app: the plan kept on the phone, when nothing newer was read meanwhile.
// Never throws; a damaged file is no plan.
let loading: Promise<void> | null = null;
export function loadKeptPlan(): Promise<void> {
  if (loading) return loading;
  const mine = generation;
  loading = shelf
    .read()
    .then((text) => {
      if (!text || plan !== undefined || mine !== generation) return;
      const read = JSON.parse(text) as Plan;
      if (read && Array.isArray(read.decks)) plan = read;
    })
    .catch(() => {})
    .finally(() => {
      loading = null;
    });
  return loading;
}
export const keptDeck = (id: string) => decks.get(id);
export function keepDeck(deck: Deck) {
  decks.set(deck.id, deck);
}

type Reader = { fetchPlan(): Promise<Plan | null>; fetchDeck(id: string): Promise<Deck> };

// Never throws: a failed read keeps what was there (the screen then reads by itself, as before).
export function preloadPlan(api: Reader): Promise<void> {
  if (running) return running;
  void loadKeptPlan(); // a new start: the plan from the phone shows while the server is asked
  const mine = generation;
  running = Promise.resolve()
    .then(() => api.fetchPlan())
    .then(async (next) => {
      if (mine !== generation) return;
      keepPlan(next);
      const ahead = (next?.decks ?? []).slice(0, DECKS_AHEAD);
      const read = await Promise.allSettled(ahead.map((d) => api.fetchDeck(d.id)));
      if (mine !== generation) return;
      for (const r of read) if (r.status === 'fulfilled') decks.set(r.value.id, r.value);
    })
    .catch(() => {})
    .finally(() => {
      running = null;
    });
  return running;
}

export function forgetPlan() {
  generation++;
  plan = undefined;
  decks.clear();
  running = null;
  loading = null;
  store(null);
}
