import { api } from '@/auth/boot';
import { bigCelebration, countRound, endKind, streakMilestone } from '@/review/rounds';
import { getRound, setPhase, type RoundEnd } from '@/review/round-store';
import { savesDone } from '@/review/saver';
import { markStreakShown, streakPeek, streakToShow } from '@/review/streak';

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

// Build 18, item 129 (Hamid: "after a swipe an empty card shows for about a second"): that card was the wait after the
// LAST swipe of a round: first the last save, then up to 1.5 s for the streak, the learned count and the name. Now the
// extras are read ahead, while the learner looks at the round's last item, and the round card comes with the swipe.
// Read ahead only counts when an earlier word of this round was swiped and saved before the read: then the server's
// streak already has today. The last swipe itself is added by the phone (a new word that was planted = one more learned).
type Warm = { items: unknown; done: number; value: { streak: Awaited<ReturnType<typeof streakPeek>> | null; learned: number | null; name: string | null } | null };
let warm: Warm | null = null;
export function prefetchRoundEnd(): void {
  const { items, log } = getRound();
  if (warm?.items === items) return;
  const mine: Warm = (warm = { items, done: log.length, value: null });
  void savesDone()
    .then(() =>
      Promise.all([
        inTime(Promise.resolve().then(() => api.fetchSummary()).then((s) => streakPeek(s))),
        inTime(Promise.resolve().then(() => api.fetchMemory())),
        inTime(Promise.resolve().then(() => api.fetchProfile())),
      ]),
    )
    .then(([streak, memory, profile]) => {
      mine.value = { streak, learned: memory ? memory.learning + memory.mastered : null, name: profile?.name?.trim() || null };
    })
    .catch(() => {});
}
// The round card from what was read ahead, with no wait. null = not ready or not sure: `showRoundEnd` makes it the slow way.
export function fastRoundEnd(): RoundEnd | null {
  const { items, log, rest, info } = getRound();
  const got = warm?.items === items ? warm : null;
  warm = null;
  if (!got?.value || !got.value.streak || got.value.learned == null) return null;
  // A word swiped before the read (not practice: a right answer saves nothing), so today is in the server's streak.
  if (!log.slice(0, got.done).some((d) => d.kind !== 'practice')) return null;
  const kind = endKind(info, rest.length);
  if (kind !== 'more') return null; // the day's last card shows the day's numbers: they are read after the last save
  const counts = countRound(log);
  const since = counts.newWords - countRound(log.slice(0, got.done)).newWords; // planted with the last swipe
  const { streak, learned, name } = got.value;
  if (streak.firstToday) void markStreakShown(streak.day);
  return {
    counts,
    kind,
    name,
    today: null,
    streakDays: streak.days,
    big: bigCelebration({ firstToday: streak.firstToday, learnedNow: learned + since, newThisRound: counts.newWords }),
    bigStreak: streak.firstToday && streak.days != null && streakMilestone(streak.days),
    streakCard: streak.firstToday && streak.days != null,
    practiceLine: !rest.length && !!info.newWordsDone && counts.newWords > 0,
    celebrated: false,
  };
}
// Tests only.
export const resetRoundEndAhead = () => void (warm = null);

// The round card comes on screen (the same card again after a restart: `celebrated` stays as it was).
// Undo while the card was being made brings a card back: then the round goes on and no round card comes.
export async function showRoundEnd(): Promise<void> {
  const end = await makeRoundEnd();
  const now = getRound();
  if (now.index < now.items.length || now.phase !== 'round') return;
  setPhase('end', end);
}
