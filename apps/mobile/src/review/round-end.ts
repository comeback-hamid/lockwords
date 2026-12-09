import { api } from '@/auth/boot';
import { bigCelebration, countRound, endKind, streakMilestone } from '@/review/rounds';
import { getRound, setPhase, type RoundEnd } from '@/review/round-store';
import { streakToShow } from '@/review/streak';

// Round 4 (docs/v2/round-4.md, A2 and A3): the round on screen is done and every swipe is saved. The round card is made
// from the app's own count (the round's log) and what the server said with the round. The streak and the words learned
// so far are extras: without them the card still shows, with no streak line and the normal confetti.
// The extras get this long (batch 0, 2026-12-08): with no limit a slow network kept the screen blank after the last swipe.
export const EXTRAS_WAIT_MS = 1500;
function inTime<T>(work: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), EXTRAS_WAIT_MS)));
  return Promise.race([work.catch(() => null), late]).finally(() => clearTimeout(timer));
}

// Today's planted and watered words, as the server counts them. An older server has none: null.
export function dayNumbers(today: { planted?: number; watered?: number } | null | undefined): { planted: number; watered: number } | null {
  return today && today.planted != null && today.watered != null ? { planted: today.planted, watered: today.watered } : null;
}

export async function makeRoundEnd(): Promise<RoundEnd> {
  const { log, rest, info } = getRound();
  const counts = countRound(log);
  const kind = endKind(info, rest.length);
  const [streak, memory, profile, summary] = await Promise.all([
    inTime(Promise.resolve().then(() => streakToShow())),
    inTime(Promise.resolve().then(() => api.fetchMemory())),
    inTime(Promise.resolve().then(() => api.fetchProfile())), // V3: "Great job, <name>!"
    // Build 12 (item 96): the day's last card shows what was planted and watered today. Asked only when the day ends.
    kind === 'allDone' ? inTime(Promise.resolve().then(() => api.fetchSummary())) : null,
  ]);
  const firstToday = streak?.firstToday ?? false;
  const learnedNow = memory ? memory.learning + memory.mastered : 0;
  return {
    counts,
    kind,
    name: profile?.name?.trim() || null,
    today: dayNumbers(summary?.today),
    streakDays: streak?.days ?? null,
    big: bigCelebration({ firstToday, learnedNow, newThisRound: memory ? counts.newWords : 0 }),
    bigStreak: firstToday && streak?.days != null && streakMilestone(streak.days),
    // V3 (docs/product.md 7.0): round 1 of the day ends with the streak card (S1), from a 2-day streak.
    streakCard: firstToday && streak?.days != null,
    // "That's all the new words for today. Now we practice.": on the round that used up today's new words, when the
    // rounds go on with practice.
    practiceLine: kind === 'more' && !rest.length && !!info.newWordsDone && counts.newWords > 0,
    celebrated: false,
  };
}

// The round card comes on screen (the same card again after a restart: `celebrated` stays as it was).
// Undo while the card was being made brings a card back: then the round goes on and no round card comes.
export async function showRoundEnd(): Promise<void> {
  const end = await makeRoundEnd();
  const now = getRound();
  if (now.index < now.items.length || now.phase !== 'round') return;
  setPhase('end', end);
}
