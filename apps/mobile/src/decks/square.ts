import { colors, levelColor } from '@/theme/theme';

// The color of a word's level square on the Decks tab and the deck page (round 2, part 5; Hamid, 2026-12-03):
// a word that was never reviewed is gray. It turns green with its first review (stage 1 and up).
export const NOT_REVIEWED = colors.line;
export const squareColor = (stage: number) => (stage < 1 ? NOT_REVIEWED : levelColor(stage));
