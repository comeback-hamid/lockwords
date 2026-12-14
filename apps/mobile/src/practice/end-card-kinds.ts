import type { SessionEnd } from '@/review/round-store';

// The end cards of a session, as plain data (no UI imports, so analytics can read them; end-cards.tsx draws them).
/**
 * A card lists at most this many words; one more chip says how many are left out ("+12 more"). Hamid, 2026-12-14:
 * "show just about 8 words". A small phone shows fewer: the card measures what fits (`chip-fit.ts`). Was 12 (#386).
 */
export const CHIPS_MAX = 8;

// The cards of this session, in order: the celebration, then the planted words and the watered words when there are any.
export type EndCardKind = 'celebrate' | 'planted' | 'watered';
export function endCardsOf(end: SessionEnd): EndCardKind[] {
  return ['celebrate', ...(end.planted.length ? (['planted'] as const) : []), ...(end.watered.length ? (['watered'] as const) : [])];
}
