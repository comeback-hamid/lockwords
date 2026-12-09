// The daily "Do you remember this word?" notification (feedback item 121, docs/product.md 7.4): which word on which
// day. The phone schedules the notifications itself (Expo push and Firebase are blocked for many learners), so the
// server only says the words: one for today and one for each of the next 6 days on the learner's clock.
// Pure: `now` and the time zone are passed in. Nothing here touches a card.
import { appIsNative, type Learner } from '../plan/learner.js';
import { isFinished, placed, type PlanRow } from '../plan/order.js';
import { offsetMinutes, validZone } from '../review/day.js';

export const DAYS = 7;
const NEXT_DECKS = 2; // the deck in use and the one after it
const DAY_MS = 86_400_000;

export type HardCard = { id: string; word: string; translation: string; missedAt: Date | null }; // missedAt: the newest Hard swipe or wrong answer
export type NextCard = { id: string; word: string; translation: string; band: string | null }; // an unseen word, in plan order
export type DayWord = { day: string; cardId: string; word: string; translation: string; kind: 'hard' | 'next' }; // day = "YYYY-MM-DD" on the learner's clock

// The language of the notification's own text: the same line as the app text (7.6). No profile yet: their own.
export const language = (learner: Pick<Learner, 'level' | 'appLanguage'> | null): 'native' | 'target' => (!learner || appIsNative(learner) ? 'native' : 'target');

// The decks whose unseen words may be shown: the deck in use and the next one, when their words have a meaning.
export const nextDecks = (rows: PlanRow[]): string[] =>
  placed(rows)
    .filter((d) => !isFinished(d))
    .slice(0, NEXT_DECKS)
    .filter((d) => d.state === 'ready')
    .map((d) => d.id);

const BAND: Record<string, number> = { stretch: 0, at_level: 1 }; // "a word the learner likely doesn't know": the hardest band first
const bandOf = (c: NextCard) => BAND[c.band ?? ''] ?? 2;

// A day's word depends on the day's number, not on when the app asks. The app asks again every time it opens, so
// with a plain list a learner who opens it daily would get the list's first word every day. Hard words have the even
// days and words of the next deck the odd ones; each kind walks through its list, one place per turn. With one kind
// only, it has every day. A word already in the answer is passed over, and a kind with no word left gives its day to
// the other. Both lists empty or used up: the answer is shorter than 7.
export function dayWords(input: { hard: HardCard[]; next: NextCard[]; now: Date; timeZone?: string }): DayWord[] {
  const hard = [...input.hard].sort((a, b) => (b.missedAt?.getTime() ?? 0) - (a.missedAt?.getTime() ?? 0)).map((c) => ({ ...c, kind: 'hard' as const }));
  const next = [...input.next].sort((a, b) => bandOf(a) - bandOf(b)).map((c) => ({ ...c, kind: 'next' as const }));
  const both = hard.length > 0 && next.length > 0;
  const local = input.now.getTime() + offsetMinutes(input.now, validZone(input.timeZone)) * 60_000; // the wall clock, as if it were UTC
  const today = Math.floor(local / DAY_MS);
  const used = new Set<string>();
  const take = <T extends { id: string }>(list: T[], start: number): T | undefined => {
    for (let i = 0; i < list.length; i++) {
      const card = list[(start + i) % list.length]!;
      if (!used.has(card.id)) return card;
    }
    return undefined;
  };
  const out: DayWord[] = [];
  for (let n = today; n < today + DAYS; n++) {
    const turn = both ? Math.floor(n / 2) : n;
    const hardFirst = next.length === 0 || (both && n % 2 === 0);
    const picked = hardFirst ? (take(hard, turn) ?? take(next, turn)) : (take(next, turn) ?? take(hard, turn));
    if (!picked) break;
    used.add(picked.id);
    out.push({ day: new Date(n * DAY_MS).toISOString().slice(0, 10), cardId: picked.id, word: picked.word, translation: picked.translation, kind: picked.kind });
  }
  return out;
}
