// The widget's look rule (docs/product.md 7.4). iOS never tells us that a person saw a widget, so a "look" is a
// time slot: a hard word is on the widget for 30 minutes at a time, and has had its turn after 5 slots.
// At night nobody has the chance to look, so a night slot is not a look. But the words still take turns then:
// before 2026-12-03 the night had no slots, and one word stayed on the widget for 8 hours.
// Pure: `now` and the time zone are passed in. Looks never touch a card's stage, due date or hard mark.
import { offsetMinutes, validZone } from '../review/day.js';

export const SLOT_MINUTES = 30;
export const LOOKS = 5; // looks per word in one lap
const GROUP = 6; // words that take turns, so one word comes back about every 3 hours
const DAY_START = 7; // looks are counted from 07:00 to 23:00 on the learner's clock
const DAY_END = 23;
const PLAN_HOURS = 48;
const SLOT_MS = SLOT_MINUTES * 60_000;
const HOUR_MS = 3_600_000;

export type HardWord = { cardId: string; word: string; translation: string; createdAt: Date; looks: number };
// newLap: this slot starts a new lap (every word back to 0). night: a turn between 23:00 and 07:00, not a look.
export type KeptSlot = { at: Date; end: Date; cardId: string; newLap?: true; night?: true };
export type Slot = KeptSlot & { word: string; translation: string; look: number };
export type WidgetState = { slots: KeptSlot[]; looks: Record<string, number>; countedUntil: Date };

export const emptyState = (now: Date): WidgetState => ({ slots: [], looks: {}, countedUntil: now });

// Every half hour from now for the next 48 hours, day and night. The first one is the half hour we are in.
// shortcut: one clock offset for the whole plan, so a plan made just before a clock change is an hour off after it
// (twice a year, until the app is opened again).
function halfHours(now: Date, timeZone?: string): { at: Date; end: Date; night: boolean }[] {
  const offset = offsetMinutes(now, validZone(timeZone)) * 60_000;
  const until = now.getTime() + PLAN_HOURS * HOUR_MS;
  const times: { at: Date; end: Date; night: boolean }[] = [];
  // `wall` is the learner's wall clock, as if it were UTC.
  for (let wall = Math.floor((now.getTime() + offset) / SLOT_MS) * SLOT_MS; wall - offset < until; wall += SLOT_MS) {
    const hour = new Date(wall).getUTCHours();
    times.push({ at: new Date(wall - offset), end: new Date(wall - offset + SLOT_MS), night: hour < DAY_START || hour >= DAY_END });
  }
  return times;
}

// The slots that count as a look: the day's half hours.
export function slotTimes(now: Date, timeZone?: string): { at: Date; end: Date }[] {
  return halfHours(now, timeZone).filter((t) => !t.night).map(({ at, end }) => ({ at, end }));
}

// Fewest looks first, then the oldest card. Words made in the same moment keep the order they came in (the store
// sorts by deck position).
const inOrder = (words: HardWord[]) => [...words].sort((a, b) => a.looks - b.looks || a.createdAt.getTime() - b.createdAt.getTime());

// Who takes turns, and who waits. The app asks for a new plan every time it opens, so the group must come out the
// same each time: the words whose looks have started stay in it, and the oldest waiting words fill it up to 6.
function pickGroup(words: HardWord[]): { group: HardWord[]; waiting: HardWord[] } {
  const open = words.filter((w) => w.looks < LOOKS);
  const started = inOrder(open.filter((w) => w.looks > 0)).slice(0, GROUP);
  const rest = inOrder(open.filter((w) => !started.includes(w)));
  const fill = rest.slice(0, GROUP - started.length);
  return { group: inOrder([...started, ...fill]), waiting: rest.slice(fill.length) };
}

export function makePlan(words: HardWord[], now: Date, timeZone?: string): { slots: Slot[]; endsAt: Date | null } {
  if (words.length === 0) return { slots: [], endsAt: null };
  let waiting: HardWord[] = [];
  let group: HardWord[] = [];
  const startLap = (reset: boolean) => {
    ({ group, waiting } = pickGroup(words.map((w) => ({ ...w, looks: reset ? 0 : Math.min(w.looks, LOOKS) }))));
  };
  startLap(false);
  const slots: Slot[] = [];
  const times = halfHours(now, timeZone);
  let last: string | undefined; // the word of the slot before
  for (let i = 0; i < times.length; i++) {
    const time = times[i]!;
    if (time.night) {
      // The night: the group's words go on taking turns, and nothing is counted. When every word had its 5 looks,
      // the words of the next lap take the turns; the lap itself starts in the morning.
      let n = 1;
      while (times[i + n]?.night) n += 1;
      const done = group.length === 0;
      const list = done ? pickGroup(words.map((w) => ({ ...w, looks: 0 }))).group : group;
      for (let j = 0; j < n; j++) {
        // The night ends on the last word of the list, so the morning's word (the first) is a new one.
        let word = list[(((j - n) % list.length) + list.length) % list.length]!;
        if (j === 0 && word.cardId === last && list.length > 2) word = list[list.length - 2]!; // not the evening's last word again
        const { at, end } = times[i + j]!;
        slots.push({ at, end, cardId: word.cardId, word: word.word, translation: word.translation, look: done ? LOOKS : word.looks, night: true });
      }
      last = slots.at(-1)!.cardId;
      i += n - 1;
      continue;
    }
    let newLap = false;
    if (group.length === 0) {
      startLap(true); // every word had its 5 looks
      newLap = true;
    }
    const word = group.shift()!;
    word.looks += 1;
    slots.push({ at: time.at, end: time.end, cardId: word.cardId, word: word.word, translation: word.translation, look: word.looks, ...(newLap ? { newLap: true as const } : {}) });
    last = word.cardId;
    if (word.looks < LOOKS) group.push(word);
    else if (waiting.length > 0) group.unshift(waiting.shift()!); // the next word takes the free place and shows next
  }
  return { slots, endsAt: slots.at(-1)!.end };
}

// One look for every kept day slot whose end has passed since the last count. A night slot is not a look.
export function countPassed(state: WidgetState, now: Date): WidgetState {
  let looks = { ...state.looks };
  for (const slot of state.slots) {
    if (slot.night || slot.end.getTime() <= state.countedUntil.getTime() || slot.end.getTime() > now.getTime()) continue;
    if (slot.newLap) looks = {};
    looks[slot.cardId] = Math.min((looks[slot.cardId] ?? 0) + 1, LOOKS);
  }
  return { ...state, looks, countedUntil: now };
}

// A word swiped Hard again starts at 0 looks. What already passed is counted first, so it cannot come back later.
export function resetLooks(state: WidgetState, cardId: string, now: Date): WidgetState {
  const counted = countPassed(state, now);
  return { ...counted, looks: Object.fromEntries(Object.entries(counted.looks).filter(([id]) => id !== cardId)) };
}
