import { api } from '@/auth/boot';
import { sessionWords } from '@/practice/end-words';
import { knownStreak, practiceState, sessionMinutesOf } from '@/practice/session';
import { getRound, type SessionEnd } from '@/review/round-store';

// b20-practice-minutes: the end cards of the session that just reached its goal, from its log and the server's streak.
// The streak is read for 1.5 s at most; without it the card shows the streak the phone knows (plus one on the day's
// first goal), or no streak line when it knows none.
export const STREAK_WAIT_MS = 1500;
function inTime<T>(work: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), STREAK_WAIT_MS)));
  return Promise.race([work.catch(() => null), late]).finally(() => clearTimeout(timer));
}

// `firstToday`: the day's first goal (the streak counts up by one). `dayOne`: the first goal ever (the Day 1 card).
export async function makeSessionEnd({ firstToday, dayOne = false }: { firstToday: boolean; dayOne?: boolean }): Promise<SessionEnd> {
  const now = practiceState();
  const { extra } = now;
  const minutes = sessionMinutesOf(now); // a "practice more" session: its own pick, not the daily minimum
  const summary = await inTime(Promise.resolve().then(() => api.fetchSummary()));
  let days: number | null = summary ? summary.streakDays : knownStreak();
  // The goal may not be on the server yet: the phone adds today.
  if (days != null && firstToday && !summary?.goalReached) days += 1;
  const stamp = String(Date.now());
  return {
    minutes,
    extra,
    dayOne,
    streakDays: dayOne ? 1 : days,
    streakFrom: dayOne ? 0 : firstToday && days != null ? days - 1 : null,
    ...sessionWords(getRound().log, stamp),
    card: 0,
    celebrated: false,
    stamp,
  };
}
