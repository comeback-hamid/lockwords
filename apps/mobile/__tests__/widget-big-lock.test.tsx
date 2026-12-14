import type { WidgetProps } from '@/widgets/timeline';

// Hamid, 2026-12-14: "I prefer to just have the word and meaning with the biggest possible font and bright color."
// iOS tints lock screen widgets itself, so we cannot pick a color: the lock screen widget drops the plant icon, shows
// the word as big and heavy as fits and the meaning big at full strength (no dimming). The home screen word grows a
// little too. The widget's function comes to the app as its source, so the test runs that source with plain
// stand-ins (as widget-long-word.test.tsx does).
jest.mock('expo-widgets', () => ({ createWidget: (_name: string, source: unknown) => ({ source }) }));

type Mod = { modifier: string; args: unknown[] };
type El = { part: string; children?: unknown; modifiers?: Mod[] };
const PARTS = ['Circle', 'HStack', 'Image', 'Spacer', 'Text', 'VStack', 'ZStack'];
const scope = new Proxy({} as Record<string, unknown>, {
  has: (_t, name) => typeof name === 'string' && !(name in globalThis),
  get: (_t, name: string) => {
    if (name === '_jsx' || name === '_jsxs') return (type: string, p: Record<string, unknown>): El => ({ part: type, ...p });
    if (PARTS.includes(name)) return name;
    return (...args: unknown[]) => ({ modifier: name, args });
  },
});
// eslint-disable-next-line @typescript-eslint/no-require-imports
const source = String((require('@/widgets/lockwords-widget').default as { source: unknown }).source);
const widget = new Function('scope', `with (scope) { return (${source}); }`)(scope) as (p: WidgetProps, e: object) => El;

function parts(node: unknown, out: El[] = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) return (node.forEach((n) => parts(n, out)), out);
  const el = node as El;
  out.push(el);
  parts(el.children, out);
  return out;
}
const mod = (el: El, name: string) => (el.modifiers ?? []).find((m) => m.modifier === name)?.args[0];
const font = (el: El) => mod(el, 'font') as { size: number; weight?: string };
const word: WidgetProps = { kind: 'word', word: 'la cuenta', meaning: 'the bill', look: 1, kai: '', url: 'lockwords://card/1', plant: 'file:///w/plant-1.png' };
const env = (widgetFamily: string) => ({ widgetFamily, colorScheme: 'light', widgetRenderingMode: 'fullColor' });
const text = (tree: El, t: string) => parts(tree).find((el) => el.part === 'Text' && el.children === t)!;

describe('lock screen, rectangular', () => {
  const tree = widget(word, env('accessoryRectangular'));

  test('shows no plant icon: only the word and its meaning', () => {
    expect(parts(tree).filter((el) => el.part === 'Image')).toHaveLength(0);
  });

  test('the word is as big and heavy as fits, and shrinks for a long word', () => {
    const w = text(tree, 'la cuenta');
    expect(font(w).size).toBeGreaterThanOrEqual(22);
    expect(['heavy', 'black']).toContain(font(w).weight);
    expect(mod(w, 'lineLimit')).toBe(1);
    expect(mod(w, 'minimumScaleFactor')).toBeLessThan(1);
  });

  test('the meaning is big and at full strength (not dimmed)', () => {
    const m = text(tree, 'the bill');
    expect(font(m).size).toBeGreaterThanOrEqual(17);
    expect(font(m).weight).toBe('semibold');
    expect(mod(m, 'opacity')).toBeUndefined();
  });
});

test('next to the date the widget still says "word · meaning"', () => {
  expect(widget(word, env('accessoryInline')).children).toBe('la cuenta · the bill');
});

test.each([
  ['systemSmall', {}, 21],
  ['systemSmall', { picture: 'file:///w/pic-1.png' }, 20],
  ['systemMedium', {}, 26],
])('home screen %s %o: the short word is a bit bigger than before', (family, over, min) => {
  const w = text(widget({ ...word, ...over }, env(family)), 'la cuenta');
  expect(font(w).size).toBeGreaterThanOrEqual(min);
});
