import { api } from '@/auth/boot';
import { CARDS_WAIT_MS, inTime, TAPPED_WAIT_MS } from '@/platform/in-time';
import { preloadPictures } from '@/review/flashcard';
import { appendItems, getRound } from '@/review/round-store';
import { savesDone } from '@/review/saver';
import { keepVoicesAhead } from '@/review/voice-files';
import type { Round } from '@/review/types';

// b20-practice-minutes (specs/review/mobile, "Cards with no rounds"): the practice screen shows the server's items one
// after another. The server still answers in rounds (`POST /v1/review/next`); the learner never sees them. The next
// answer is asked ahead when 3 items are left, so the next card shows with no wait. Swipes may still be saving when it
// is asked, so the server may send cards of this round again: `appendItems` leaves out every item already in the
// round (Hamid, 2026-12-14: a word card shows once in a round). Only when the server has truly nothing new after the
// saves may a word of this round come again.
export const AHEAD_AT = 3;
const PRELOAD_FIRST = 3; // the pictures and sounds of the next answer's first cards are loaded while the last ones show
type Ahead = { next: Promise<Round | null> };
let ahead: Ahead | null = null;

export function askAhead() {
  const { info } = getRound();
  if (ahead || info.canContinue === false) return;
  ahead = { next: Promise.resolve()
      .then(() => api.nextRound())
      .then((r) => (preloadPictures(r.items.slice(0, PRELOAD_FIRST).map((i) => (i.card as { imageUrl?: string | null }).imageUrl)), keepVoicesAhead(r.items.slice(0, PRELOAD_FIRST).map((i) => i.card.voiceUrl)), r))
      .catch(() => null) };
}
export const dropAhead = () => void (ahead = null);

// The stream ran out: the next answer joins it. 'more' = new items; 'soon' = new words are being made; 'allDone' =
// nothing more today; 'failed' = it could not be loaded, or not in time. `wanted`: false once the round left the screen
// (an answer that comes after that joins nothing).
export async function takeNext(wanted: () => boolean = () => true): Promise<'more' | 'soon' | 'allDone' | 'failed'> {
  const early = ahead;
  ahead = null;
  try {
    // An early answer that hangs is given up: the server is asked again.
    const asked = early ? await inTime(() => early.next, TAPPED_WAIT_MS).catch(() => null) : null;
    if (!wanted()) return 'failed';
    if (asked && appendItems(asked)) return 'more';
    await inTime(savesDone, CARDS_WAIT_MS); // the last answers are on the server, so it sends what comes after them
    const next = await inTime(() => api.nextRound(), CARDS_WAIT_MS);
    if (!wanted()) return 'failed';
    if (appendItems(next) || appendItems(next, true)) return 'more'; // nothing new: a word of this round may come again
    return next.wordsMaking ? 'soon' : 'allDone';
  } catch {
    return 'failed';
  }
}
