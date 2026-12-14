import { t } from '@/i18n';
import { infoParts, type WordInfo } from '@/review/word-info';

import { track } from './index';

// The word info line on the card back (2026-12-14): said once per card per app run, so a card flipped again, or the
// same word later in the session, is not counted twice. The line's parts are counted, never their words.
const seen = new Set<string>();

export function noteWordInfoSeen(cardId: string, info: WordInfo | null | undefined) {
  if (seen.has(cardId)) return;
  const parts = infoParts(info, t).length;
  if (parts === 0) return;
  seen.add(cardId);
  track('word_info_seen', { card_id: cardId, parts, level: info?.level && /^[ABC][12]$/.test(info.level) ? info.level : null });
}

export function forgetWordInfoSeen() {
  seen.clear();
}
