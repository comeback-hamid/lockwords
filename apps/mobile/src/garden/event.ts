// Which garden clip a saved answer plays (b20-garden-animations; docs/product.md 7.5). The app knows the word before the
// save and the save's answer (`stage`, `planted`, `known`); the server sends nothing new and decides every stage.
// Not planted → planted: plant. The same stage: water. One stage up: grow. One stage down: back (a step back).
// Too easy, a jump of more than one stage, or a word still not planted: no clip. Pure, for tests.

export type GardenAction = 'plant' | 'water' | 'grow' | 'back';
/** One practice event for one word. `id` is unique to the word and this answer, so a clip never plays twice. */
export type GardenEvent = { id: string; action: GardenAction; from: number | 'empty' };
export type GardenWordState = { stage: number; planted?: boolean; known?: boolean };

const clamp = (stage: number) => Math.max(0, Math.min(5, Math.round(stage)));

export function gardenEvent(before: GardenWordState, after: GardenWordState, id: string): GardenEvent | null {
  if (before.known || after.known) return null;
  // An older server sends no `planted`: a word is then taken as planted (no plant clip; water and grow still play).
  const wasPlanted = before.planted !== false;
  const isPlanted = after.planted !== false;
  if (!wasPlanted) return isPlanted && after.planted === true && clamp(after.stage) === 0 ? { id, action: 'plant', from: 'empty' } : null;
  if (!isPlanted) return null;
  const from = clamp(before.stage);
  const step = clamp(after.stage) - from;
  if (step === 0) return { id, action: 'water', from };
  if (step === 1) return { id, action: 'grow', from };
  if (step === -1) return { id, action: 'back', from };
  return null;
}
