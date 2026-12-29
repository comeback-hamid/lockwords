import { act, render, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AccessibilityInfo } from 'react-native';

import SPEC from '@/onboarding/grow/grow-spec.json';
import { CAPTION_LAYERS, colorAt, growFrameSvg, growSpec, LABEL_LAYERS, movesIn, sample, seenIn, stepWindow, type GrowSpec } from '@/onboarding/grow/lottie';
import { GrowArt } from '@/onboarding/grow/grow-art';
import { GrowStory, STEP_MS } from '@/onboarding/grow-story';

jest.unmock('@/onboarding/grow/grow-art'); // hoisted by Jest: this file draws the real art

// Intro card 4 is Hamid's "How a word grows" (2026-12-12): docs/design/lockwords-grow.json, a Lottie file (360 × 386,
// 60 fps, 12 s, markers 0, 98, 216, 334, 452, 570). The app plays it with its own small player, and draws the
// caption and the six labels as app text, in the learner's language, on the same clock.
const all = { includeHiddenElements: true };
const source = JSON.parse(readFileSync(join(__dirname, '../../../docs/design/lockwords-grow.json'), 'utf8'));
const spec = SPEC as unknown as GrowSpec;

test('grow-spec.json is made from the design file (npm run grow:gen)', () => {
  expect(growSpec(source)).toEqual(spec);
});

test('the six markers and the 12 seconds of the design', () => {
  expect(spec).toMatchObject({ w: 360, h: 386, fr: 60, op: 720, markers: [0, 98, 216, 334, 452, 570] });
  expect(STEP_MS).toEqual([1633, 1967, 1967, 1966, 1967]); // marker to marker, in ms
});

test('the outlined English lettering is not in the art: the caption and label layers are text', () => {
  const names = (layers: GrowSpec['layers']): string[] => layers.flatMap((l) => [l.n, ...names(l.children ?? [])]);
  const left = names(spec.layers);
  for (const ind of [...CAPTION_LAYERS, ...LABEL_LAYERS]) expect(left).not.toContain(source.layers.find((l: { ind: number }) => l.ind === ind).nm);
  expect(spec.captions).toHaveLength(6);
  expect(spec.labels).toHaveLength(6);
  expect(growFrameSvg(spec, 719)).toContain('<path');
});

test('a label is grey before its stage, green on it, and a darker grey after it', () => {
  const day = spec.labels[1]!.color;
  expect(colorAt(day, 0)).toBe('#736f64');
  expect(colorAt(day, 150)).toBe('#32612c');
  expect(colorAt(day, 300)).toBe('#605f52');
  expect(sample(spec.captions[0]!.ks.o, 0)[0]).toBe(100); // the first line shows at once
});

test('the story names every stage in the learner language, as app text', async () => {
  await render(<GrowStory active />);
  expect(screen.getByTestId('grow-art', all)).toBeTruthy();
  expect(screen.getAllByTestId('intro-plant-time', all).map((el) => el.props.children)).toEqual(['New word', '1 day', '3 days', '1 week', '1 month', 'Mastered']);
  expect(screen.getByLabelText('A new word starts as a seed. Reviews after one day, three days, one week and one month help it grow from a sprout into a flower. A full bloom means the word is mastered.')).toBeTruthy();
});

test('a label of one word has one line, so a long word shrinks and never breaks ("Dominada / s", 2026-12-29)', async () => {
  await render(<GrowStory active />);
  expect(screen.getAllByTestId('intro-plant-time', all).map((el) => el.props.numberOfLines)).toEqual([2, 2, 2, 2, 2, 1]);
});

test('Reduce Motion: the last frame and its line at once, the last label lit', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await render(<GrowStory active />);
  await act(async () => {});
  expect(screen.getByTestId('grow-caption', all).props.children).toBe('Now the word stays with you.');
  expect(screen.getAllByTestId('intro-plant-time', all)[5]!.props.accessibilityState).toMatchObject({ selected: true });
});

test('in each step only the layers that move there run on every frame', () => {
  const count = (step: number) => {
    const [lo, hi] = stepWindow(spec, step);
    const walk = (layers: GrowSpec['layers']): number => layers.reduce((n, l) => n + (seenIn(l, lo, hi) && movesIn(l, lo, hi) ? 1 : 0) + walk(l.children ?? []), 0);
    return walk(spec.layers);
  };
  const ever = (layers: GrowSpec['layers']): number => layers.reduce((n, l) => n + (movesIn(l, 0, spec.op) ? 1 : 0) + ever(l.children ?? []), 0);
  for (let step = 1; step < 5; step++) expect(count(step)).toBeLessThan(ever(spec.layers) * 0.6); // the middle steps move less than 60 % of it
  const sun = spec.layers.find((l) => l.n === 'Sun · orbit')!;
  expect(movesIn(sun, ...stepWindow(spec, 0))).toBe(true); // the sun turns all the time
});

test('the real art draws every step (the screen tests get a stand-in, jest.setup.tsx)', async () => {
  const { makeMutable } = jest.requireActual('react-native-reanimated');
  type Node = { type: string; children: (Node | string)[] };
  const paths = (n: Node | string): number => (typeof n === 'string' ? 0 : (n.type === 'RNSVGPath' ? 1 : 0) + n.children.reduce((sum, c) => sum + paths(c), 0));
  const frame = makeMutable(0);
  const view = await render(<GrowArt frame={frame} width={360} step={0} />);
  for (let step = 0; step < 6; step++) {
    await view.rerender(<GrowArt frame={frame} width={360} step={step} />);
    expect(paths(screen.getByTestId('grow-art', all) as unknown as Node)).toBeGreaterThan(40); // the pot, the plant, the sun, the row
  }
});
