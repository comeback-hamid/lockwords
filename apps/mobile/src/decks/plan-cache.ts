import type { Deck, Plan } from '@/api/client';

// Build 12 feedback, item 105 (Hamid, 2026-12-09: "small loading spinners still show, for example when opening the
// Decks tab"): the plan and the decks are read ahead and kept in memory, so the Decks tab and a deck page draw at once
// with what was read last, and read again in the background. Nothing is kept on the phone's disk.
// - `preloadPlan()`: the tabs call it when they show and when the app comes to the front. It also reads the first decks
//   of the plan, the ones a learner opens first.
// - `keptPlan()` / `keepPlan()`: the Decks tab starts from the kept plan and keeps every plan it reads or changes.
// - `keptDeck()` / `keepDeck()`: the same for one deck's words.
// Delete account forgets all of it (`forgetPlan`). This file imports nothing but types, so tests can reset it for
// every test (`jest.setup.tsx`); the caller hands over the server calls.
const DECKS_AHEAD = 3;

// undefined = never read; null = the server has no plan for this learner.
let plan: Plan | null | undefined;
const decks = new Map<string, Deck>();
let running: Promise<void> | null = null;
// A read still on its way when everything is forgotten is not kept.
let generation = 0;

export const keptPlan = () => plan;
export function keepPlan(next: Plan | null) {
  plan = next;
}
export const keptDeck = (id: string) => decks.get(id);
export function keepDeck(deck: Deck) {
  decks.set(deck.id, deck);
}

type Reader = { fetchPlan(): Promise<Plan | null>; fetchDeck(id: string): Promise<Deck> };

// Never throws: a failed read keeps what was there (the screen then reads by itself, as before).
export function preloadPlan(api: Reader): Promise<void> {
  if (running) return running;
  const mine = generation;
  running = Promise.resolve()
    .then(() => api.fetchPlan())
    .then(async (next) => {
      if (mine !== generation) return;
      plan = next;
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
}
