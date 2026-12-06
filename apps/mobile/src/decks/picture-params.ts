import type { PlanDeck } from '@/api/client';

// The deck page shows the deck's picture on top, in the same frame as the Decks list (round 5, part E). The deck's own
// data (GET /v1/decks/{id}) has no picture, so the Decks tab hands it over with the address.
export type DeckPictureParams = { kind?: PlanDeck['kind']; picture?: string };

// Only what is there: a deck with no picture adds nothing to the address.
export function deckPictureParams(deck: Pick<PlanDeck, 'kind' | 'pictureUrl'>): DeckPictureParams {
  if (deck.kind === 'random') return { kind: 'random' }; // our own drawing
  return deck.pictureUrl ? { picture: deck.pictureUrl } : {};
}

// What the deck page reads back: a picture to show, or null (a deck opened from somewhere else, or with no picture yet).
export function pictureFromParams(params: DeckPictureParams): Pick<PlanDeck, 'kind' | 'pictureUrl'> | null {
  if (params.kind === 'random') return { kind: 'random' };
  if (params.picture) return { kind: 'plan', pictureUrl: params.picture };
  return null;
}
