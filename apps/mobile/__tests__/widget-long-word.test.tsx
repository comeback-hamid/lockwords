import type { WidgetProps } from '@/widgets/timeline';

// Walkthrough 2026-12-08, #10: the small home screen widget cut a long phrase ("a burning sensat…"). A long word or
// phrase may take two lines and shrinks to fit; it is never cut. The widget's function comes to the app as its source
// (it runs in the widget's own runtime), so the test runs that source with plain stand-ins: each SwiftUI part becomes
// a small record and each modifier a record of its name and values, so the tree can be read.
jest.mock('expo-widgets', () => ({ createWidget: (_name: string, source: unknown) => ({ source }) }));

type El = { part: string; children?: unknown; modifiers?: Mod[] };
const PARTS = ['Circle', 'HStack', 'Image', 'Spacer', 'Text', 'VStack', 'ZStack'];
const make = (type: string, p: Record<string, unknown>): El => ({ part: type, ...p });
const scope = new Proxy({} as Record<string, unknown>, {
  has: (_t, name) => typeof name === 'string' && !(name in globalThis),
  get: (_t, name: string) => {
    if (name === '_jsx' || name === '_jsxs') return (type: string, p: Record<string, unknown>) => make(type, p);
    if (PARTS.includes(name)) return name;
    return (...args: unknown[]) => ({ modifier: name, args });
  },
});
// eslint-disable-next-line @typescript-eslint/no-require-imports
const source = String((require('@/widgets/lockwords-widget').default as { source: unknown }).source);
const widget = new Function('scope', `with (scope) { return (${source}); }`)(scope) as (p: WidgetProps, e: object) => El;

type Mod = { modifier: string; args: unknown[] };
// Every Text in the tree with its words and modifiers.
function texts(node: unknown, out: { text: string; mods: Mod[] }[] = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) return (node.forEach((n) => texts(n, out)), out);
  const el = node as El;
  if (el.part === 'Text') out.push({ text: String(el.children), mods: el.modifiers ?? [] });
  texts(el.children, out);
  return out;
}
const mod = (mods: Mod[], name: string) => mods.find((m) => m.modifier === name)?.args[0];
const props = (word: string, over: Partial<WidgetProps> = {}): WidgetProps => ({ kind: 'word', word, meaning: 'احساس سوزش', look: 1, kai: '', url: 'lockwords://card/1', plant: 'file:///w/plant-1.png', ...over });
const env = (widgetFamily: string) => ({ widgetFamily, colorScheme: 'light', widgetRenderingMode: 'fullColor' });
const wordText = (p: WidgetProps, family: string) => texts(widget(p, env(family))).find((t) => t.text === p.word)!;

describe.each([
  ['systemSmall', 'with a picture', { picture: 'file:///w/pic-1.png' }],
  ['systemSmall', 'with no picture', {}],
  ['systemMedium', 'with a picture', { picture: 'file:///w/pic-1.png' }],
])('%s widget %s', (family, _name, over) => {
  test('a long phrase may take two lines and shrink, so it is never cut', () => {
    const t = wordText(props('a burning sensation', over), family);
    expect(mod(t.mods, 'lineLimit')).toBe(2);
    expect(mod(t.mods, 'minimumScaleFactor')).toBeLessThan(1);
  });

  test('a short word stays on one line at its full size', () => {
    const short = wordText(props('la cuenta', over), family);
    const long = wordText(props('a burning sensation', over), family);
    expect(mod(short.mods, 'lineLimit')).toBe(1);
    expect((mod(short.mods, 'font') as { size: number }).size).toBeGreaterThan((mod(long.mods, 'font') as { size: number }).size);
  });
});
