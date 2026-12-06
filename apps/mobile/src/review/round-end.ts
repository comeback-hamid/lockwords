import { api } from '@/auth/boot';
import { bigCelebration, countRound, endKind, streakMilestone } from '@/review/rounds';
import { getRound, setPhase, type RoundEnd } from '@/review/round-store';
import { streakToShow } from '@/review/streak';

// Round 4 (docs/v2/round-4.md, A2 and A3): the round on screen is done and every swipe is saved. The round card is made
// from the app's own count (the round's log) and what the server said with the round. The streak and the words learned
// so far are extras: without them the card still shows, with no streak line and the normal confetti.
export async function makeRoundEnd(): Promise<RoundEnd> {
  const { log, rest, info } = getRound();
  const counts = countRound(log);
  const kind = endKind(info, rest.length);
  const [streak, memory] = await Promise.all([
    streakToShow(),
    Promise.resolve()
      .then(() => api.fetchMemory())
      .catch(() => null),
  ]);
  const firstToday = streak?.firstToday ?? false;
  const learnedNow = memory ? memory.learning + memory.mastered : 0;
  return {
    counts,
    kind,
    streakDays: streak?.days ?? null,
    big: bigCelebration({ firstToday, learnedNow, newThisRound: memory ? counts.newWords : 0 }),
    bigStreak: firstToday && streak?.days != null && streakMilestone(streak.days),
    // "That's all the new words for today. Now we practice.": on the round that used up today's new words, when the
    // rounds go on with practice.
    practiceLine: kind === 'more' && !rest.length && !!info.newWordsDone && counts.newWords > 0,
    celebrated: false,
  };
}

// The round card comes on screen (the same card again after a restart: `celebrated` stays as it was).
export async function showRoundEnd(): Promise<void> {
  setPhase('end', await makeRoundEnd());
}
