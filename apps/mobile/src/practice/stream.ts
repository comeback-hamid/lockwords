import { api } from '@/auth/boot';
import { preloadPictures } from '@/review/flashcard';
import { appendItems, getRound } from '@/review/round-store';
import { savesDone } from '@/review/saver';
import { itemId, type Round } from '@/review/types';

// b20-practice-minutes (specs/review/mobile, "Cards with no rounds"): the practice screen shows the server's items one
// after another. The server still answers in rounds (`POST /v1/review/next`); the learner never sees them. The next
// answer is asked ahead when 3 items are left, so the next card shows with no wait. Items that were still to come when
// it was asked were not saved yet, so the server may send them again: those are left out of that answer.
export const AHEAD_AT = 3;
const PRELOAD_FIRST = 3; // the pictures of the next answer's first cards are loaded while the last ones show
type Ahead = { next: Promise<Round | null>; upcoming: Set<string> };
let ahead: Ahead | null = null;

export function askAhead() {
  const { items, index, info } = getRound();
  if (ahead || info.canContinue === false) return;
  ahead = { next: Promise.resolve()
      .then(() => api.nextRound())
      .then((r) => (preloadPictures(r.items.slice(0, PRELOAD_FIRST).map((i) => (i.card as { imageUrl?: string | null }).imageUrl)), r))
      .catch(() => null), upcoming: new Set(items.slice(index).map(itemId)) };
}
export const dropAhead = () => void (ahead = null);

// The stream ran out: the next answer joins it. 'more' = new items; 'soon' = new words are being made; 'allDone' =
// nothing more today; 'failed' = it could not be loaded.
export async function takeNext(): Promise<'more' | 'soon' | 'allDone' | 'failed'> {
  const early = ahead;
  ahead = null;
  try {
    const asked = early ? await early.next : null;
    const fresh = asked ? { ...asked, items: asked.items.filter((i) => !early!.upcoming.has(itemId(i))) } : null;
    let next = fresh;
    if (!next?.items.length) {
      await savesDone(); // the last answers are on the server, so it sends what comes after them
      next = await api.nextRound();
    }
    if (next.items.length) {
      appendItems(next);
      return 'more';
    }
    return next.wordsMaking ? 'soon' : 'allDone';
  } catch {
    return 'failed';
  }
}
