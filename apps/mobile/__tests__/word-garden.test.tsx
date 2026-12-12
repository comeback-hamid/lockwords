// The word garden (b20-garden-animations, PR B): every word's plant is the 2.2 garden still, and one practice event
// (plant, water, grow, step back) plays its clip once. Guide: docs/design/CHARACTER-KAI-V2.html ("garden").
import { act, render, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AccessibilityInfo } from 'react-native';

import { gardenEvent } from '@/garden/event';
import GARDEN from '@/garden/garden-spec.json';
import { GARDEN_STILLS, gardenPlantSvg, gardenStillSvg, type GardenSpec } from '@/garden/still';
import { stageId, WordPlant } from '@/garden/word-plant';
import { GrowStory, STEP_MS } from '@/onboarding/grow-story';

const html = readFileSync(join(__dirname, '../../../docs/design/CHARACTER-KAI-V2.html'), 'utf8');
const guide = JSON.parse(html.match(/id="kai-spec">\s*(\{[\s\S]*?)<\/script>/)![1]).garden;

describe('the garden data is the guide\'s', () => {
  test('parts, stills and the 17 clips are copied as they are', () => {
    expect(GARDEN.parts).toEqual(guide.parts);
    expect(GARDEN.empty.layers).toEqual(guide.empty.layers);
    expect(GARDEN.stages.map((s: { id: string }) => s.id)).toEqual(['seed', 'sprout', 'young', 'bud', 'flower', 'bloom']);
    expect(GARDEN.stages.map((s: { layers: unknown }) => s.layers)).toEqual(guide.stages.map((s: { layers: unknown }) => s.layers));
    expect(GARDEN.clips).toHaveLength(17);
    expect(GARDEN.clips).toEqual(guide.clips);
  });

  test('the still pictures in assets/garden are drawn from that data', () => {
    expect(GARDEN_STILLS).toEqual(['empty', 'seed', 'sprout', 'young', 'bud', 'flower', 'bloom']);
    for (const id of GARDEN_STILLS) {
      const file = readFileSync(join(__dirname, `../assets/garden/${id}.svg`), 'utf8');
      expect(file).toBe(gardenStillSvg(GARDEN as unknown as GardenSpec, id));
    }
  });

  test('a still has the pot and the cream circle; the empty pot has no plant', () => {
    const seed = gardenStillSvg(GARDEN as unknown as GardenSpec, 'seed');
    expect(seed).toContain('#f1e6c9'); // the cream circle, the same in dark mode
    expect(seed).toContain('#c2532d'); // terracotta
    expect(gardenStillSvg(GARDEN as unknown as GardenSpec, 'empty')).not.toContain('#e9b83a'.toUpperCase());
  });
});

describe('which clip a saved answer plays (gardenEvent)', () => {
  const ev = (before: object, after: object) => gardenEvent(before as never, after as never, 'w1:1')?.action ?? null;
  test('first swipe on a new word: plant, from the empty pot', () => {
    expect(gardenEvent({ stage: 0, planted: false }, { stage: 0, planted: true }, 'w1:1')).toEqual({ id: 'w1:1', action: 'plant', from: 'empty' });
  });
  test('the same stage is water, one up is grow, one down is back', () => {
    expect(gardenEvent({ stage: 0, planted: true }, { stage: 0, planted: true }, 'a')).toEqual({ id: 'a', action: 'water', from: 0 });
    expect(gardenEvent({ stage: 0, planted: true }, { stage: 1, planted: true }, 'b')).toEqual({ id: 'b', action: 'grow', from: 0 });
    expect(ev({ stage: 1, planted: true }, { stage: 1 })).toBe('water'); // Hard on a sprout
    expect(gardenEvent({ stage: 2, planted: true }, { stage: 1 }, 'c')).toEqual({ id: 'c', action: 'back', from: 2 });
  });
  test('Too easy, a jump and a word still not planted have no clip', () => {
    expect(ev({ stage: 2, planted: true }, { stage: 5, known: true })).toBeNull();
    expect(ev({ stage: 1, planted: true }, { stage: 3 })).toBeNull();
    expect(ev({ stage: 0, planted: false }, { stage: 0, planted: false })).toBeNull();
    expect(ev({ stage: 0, planted: true, known: true }, { stage: 0 })).toBeNull();
  });
  test('an older server (no planted): no plant, but stage 0 counts as planted for water and grow', () => {
    expect(ev({ stage: 0 }, { stage: 0 })).toBe('water');
    expect(ev({ stage: 0 }, { stage: 1 })).toBe('grow');
  });
});

describe('WordPlant', () => {
  const still = () => String(screen.getByTestId(/^plant-still-/, { includeHiddenElements: true }).props.testID).replace('plant-still-', '');
  const clip = () => screen.queryByTestId(/^plant-clip-/, { includeHiddenElements: true })?.props.testID ?? null;

  test('a still for every stage; not planted = the empty pot; Too easy = full bloom', async () => {
    for (const [stage, id] of [[0, 'seed'], [1, 'sprout'], [2, 'young'], [3, 'bud'], [4, 'flower'], [5, 'bloom'], [9, 'bloom'], [-2, 'seed']] as const) {
      await render(<WordPlant stage={stage} testID="plant" />);
      expect(still()).toBe(id);
    }
    await render(<WordPlant stage={0} unseen testID="plant" />);
    expect(still()).toBe('empty');
    await render(<WordPlant stage={1} known testID="plant" />);
    expect(still()).toBe('bloom');
    expect(stageId(3)).toBe('bud');
  });

  test('it is its size, 24 by default, and a screen reader hears the label', async () => {
    await render(<WordPlant stage={1} testID="plant" label="Sprout" />);
    expect(screen.getByTestId('plant', { includeHiddenElements: true }).props.style).toEqual(expect.objectContaining({ width: 24, aspectRatio: 1 }));
    expect(screen.getByLabelText('Sprout')).toBeTruthy();
  });

  test('an event that fits plays its clip', async () => {
    await render(<WordPlant stage={1} event={{ id: 'e-grow', action: 'grow', from: 0 }} testID="plant" />);
    expect(clip()).toBe('plant-clip-grow-seed-sprout');
    await render(<WordPlant stage={0} event={{ id: 'e-plant', action: 'plant', from: 'empty' }} testID="plant" />);
    expect(clip()).toBe('plant-clip-plant');
  });

  test('an event that does not fit the saved stage shows the still at once', async () => {
    await render(<WordPlant stage={5} event={{ id: 'e-odd', action: 'grow', from: 0 }} testID="plant" />);
    expect(clip()).toBeNull();
    expect(still()).toBe('bloom');
  });

  test('an event plays once: the same row shown again shows the still', async () => {
    await render(<WordPlant stage={2} event={{ id: 'e-once', action: 'water', from: 2 }} testID="plant" />);
    expect(clip()).toBe('plant-clip-water-young');
    await render(<WordPlant stage={2} event={{ id: 'e-once', action: 'water', from: 2 }} testID="plant" />);
    expect(clip()).toBeNull();
    expect(still()).toBe('young');
  });

  test('Reduce Motion shows the saved stage\'s still', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    try {
      await render(<WordPlant stage={1} event={{ id: 'e-rm', action: 'grow', from: 0 }} testID="plant" />);
      expect(clip()).toBeNull();
      expect(still()).toBe('sprout');
    } finally {
      jest.restoreAllMocks();
    }
  });
});

// b20 after #364: intro card 4's grow story draws its own pot, so it takes the 2.2 plant without the pot and circle.
describe('the plant alone (for a scene with its own pot)', () => {
  test('it leaves out the circle and the pot, and keeps the plant', () => {
    const svg = gardenPlantSvg(GARDEN as unknown as GardenSpec, 'sprout');
    expect(svg).not.toContain('rx="32"'); // the cream circle
    expect(svg).not.toContain('#754330'); // the soil
    expect(svg).toContain(GARDEN.parts.mainstem[0].d);
  });
});

test('intro card 4: the grow story grows the 2.2 plant in its own pot, ending in full bloom', async () => {
  jest.useFakeTimers();
  try {
    await render(<GrowStory active />);
    for (const ms of STEP_MS) await act(async () => jest.advanceTimersByTime(ms));
    expect(screen.getByTestId('grow-plant-art-bloom', { includeHiddenElements: true })).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});
