import type { KaiMessage } from '@/api/client';

import type { KaiWordInfo } from './start';

// Build 12, item 95 (contract 13i): Kai is one chat. Lines said about a card (the Kai button on its back, Make a
// sentence) carry `card`. The word chip (Figma A6) shows under Kai's first line of each talk about a card: a talk is
// a run of lines about the same card, one after the other. Line id → what the chip shows.
type CardLine = Pick<KaiMessage, 'id' | 'from' | 'card'>;
export type Chip = { word: string } & KaiWordInfo;

export function cardChips(lines: CardLine[]): Record<string, Chip> {
  const chips: Record<string, Chip> = {};
  let talk: string | null = null; // the card of the run we are in
  let shown = false; // that run has its chip
  for (const l of lines) {
    const id = l.card?.cardId ?? null;
    if (id !== talk) {
      talk = id;
      shown = false;
    }
    if (!l.card || shown || l.from !== 'kai') continue;
    chips[l.id] = { word: l.card.word, translation: l.card.translation, stage: l.card.stage };
    shown = true;
  }
  return chips;
}
