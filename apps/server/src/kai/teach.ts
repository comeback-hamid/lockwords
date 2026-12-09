// Build 12 (94): Kai teaches two things in the chat, at natural moments, in place of the two buttons that were above
// the text box: "you can add your own words" and "you can make a deck on any topic". Pure rules; the server decides when.
//
// - Only for a learner who never did the thing (never added a word of their own; never made a deck of their own).
//   Once they did it, it is never taught again, however few times it was taught (Hamid, 2026-12-09).
// - At most one teaching moment in TEACH_GAP_DAYS days, whoever brought it up (the day's opener, or Kai in a talk).
// - Day 1 (Hamid, 2026-12-09): the learner's first opener is always a teaching moment, the 2 days do not count there
//   (`firstDay`). It is one of the TEACH_TIMES times, and every other rule stays.
// - The same thing is taught again only after TEACH_AGAIN_DAYS days, and TEACH_TIMES times at most.
// - Adding a word comes before making a deck.
export type TeachWhat = 'add_word' | 'make_deck';
export const TEACH_ORDER: readonly TeachWhat[] = ['add_word', 'make_deck'];
export const TEACH_GAP_DAYS = 2;
export const TEACH_AGAIN_DAYS = 14;
export const TEACH_TIMES = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

// What the server knows: did the learner ever do it, and when Kai taught what (any order).
export type TeachState = { addedWord: boolean; madeDeck: boolean; taught: { what: TeachWhat; at: Date }[] };
export const NOTHING_TAUGHT: TeachState = { addedWord: false, madeDeck: false, taught: [] };

const daysSince = (at: Date, now: Date) => (now.getTime() - at.getTime()) / DAY_MS;
const done = (s: TeachState, what: TeachWhat) => (what === 'add_word' ? s.addedWord : s.madeDeck);

// What Kai may teach now, in order. Empty = nothing (a moment was not long ago, or everything is done or taught enough).
// `firstDay`: the learner's first opener, where no gap of TEACH_GAP_DAYS days is asked for.
export function mayTeach(s: TeachState, now: Date, opts: { firstDay?: boolean } = {}): TeachWhat[] {
  if (!opts.firstDay && s.taught.some((t) => daysSince(t.at, now) < TEACH_GAP_DAYS)) return [];
  return TEACH_ORDER.filter((what) => {
    const mine = s.taught.filter((t) => t.what === what);
    return !done(s, what) && mine.length < TEACH_TIMES && mine.every((t) => daysSince(t.at, now) >= TEACH_AGAIN_DAYS);
  });
}
// The teaching moment of today's opener, or null.
export const dueTeach = (s: TeachState, now: Date, opts: { firstDay?: boolean } = {}): TeachWhat | null => mayTeach(s, now, opts)[0] ?? null;

// An opener kind ↔ what it teaches.
export const TEACH_KINDS = { add_word: 'teach_word', make_deck: 'teach_deck' } as const;
export const teachOf = (kind: string): TeachWhat | null => (kind === 'teach_word' ? 'add_word' : kind === 'teach_deck' ? 'make_deck' : null);
