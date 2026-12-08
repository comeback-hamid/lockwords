import { useT } from '@/i18n';

import { PlantRow } from './plant-stage';

// V3: a deck's words as a row of plants, one per word (Figma Garden stages). It replaced the level squares.
// `start`: the plants begin at the left (in a list row); without it they are centered.
// `oneLine`: never a second row; the plants get narrower when a deck has many words (the deck page).
export function LevelChain({ stages, start = false, oneLine = false }: { stages: number[]; start?: boolean; oneLine?: boolean; colorOf?: (stage: number) => string }) {
  const t = useT();
  return <PlantRow stages={stages} start={start} oneLine={oneLine} label={t('common.wordsCount', { n: stages.length })} />;
}
