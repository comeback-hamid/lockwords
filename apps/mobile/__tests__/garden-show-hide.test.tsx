// Google Play crash, 2026-12-20 (Samsung A54, Android 16, on the watering film of the end card):
// "IllegalStateException: Underflow in restore" in react-native-svg's GroupView.drawGroup. The library breaks when a
// group's opacity goes below 1, back to 1 and below 1 again inside a see-through group
// (software-mansion/react-native-svg#3136, not fixed in 15.16.2). The garden only shows or hides its parts, so it
// does that with `display` and never gives a group an opacity: the broken drawing path is never taken.
import { render } from '@testing-library/react-native';
import type { ReactTestRendererJSON } from 'react-test-renderer';

import { setGardenPlayLive, GardenPlay, PLANTING, WATERING } from '@/garden/garden-play';
import { WordPlant } from '@/garden/word-plant';

type Node = ReactTestRendererJSON | ReactTestRendererJSON[] | string | null;
function groups(node: Node, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (!node || typeof node === 'string') return out;
  if (Array.isArray(node)) {
    for (const n of node) groups(n, out);
    return out;
  }
  if (node.type === 'RNSVGGroup') out.push(node.props);
  for (const c of node.children ?? []) groups(c as Node, out);
  return out;
}

afterEach(() => setGardenPlayLive(false));

describe('the garden never fades a group (react-native-svg Android crash)', () => {
  test.each([
    ['watering film, looping', () => <GardenPlay clips={WATERING} loop holdMs={900} />],
    ['planting film', () => <GardenPlay clips={PLANTING} />],
    ['a plant playing its water clip', () => <WordPlant stage={1} event={{ id: 'e1', action: 'water', from: 1 }} />],
    ['a still plant', () => <WordPlant stage={3} />],
  ])('%s: no group has an opacity below 1; hidden parts use display', async (_name, make) => {
    setGardenPlayLive(true);
    const view = await render(make());
    const all = groups(view.toJSON());
    expect(all.length).toBeGreaterThan(3);
    for (const g of all) {
      const o = g.opacity;
      expect(o === undefined || o === 1).toBe(true);
    }
  });

  test('a part that is not on screen yet is hidden with display', async () => {
    setGardenPlayLive(true);
    const view = await render(<GardenPlay clips={WATERING} loop holdMs={900} />);
    expect(groups(view.toJSON()).some((g) => g.display === 'none')).toBe(true);
  });
});
