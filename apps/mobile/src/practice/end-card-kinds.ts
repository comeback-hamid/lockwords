import type { SessionEnd } from '@/review/round-store';

// The end cards of a session, as plain data (no UI imports, so analytics can read them; end-cards.tsx draws them).
/** A card lists at most this many words; one more chip says how many are left out ("+18 more"). */
export const CHIPS_MAX = 12;

// The cards of this session, in order: the celebration, then the planted words and the watered words when there are any.
export type EndCardKind = 'celebrate' | 'planted' | 'watered';
export function endCardsOf(end: SessionEnd): EndCardKind[] {
  return ['celebrate', ...(end.planted.length ? (['planted'] as const) : []), ...(end.watered.length ? (['watered'] as const) : [])];
}
