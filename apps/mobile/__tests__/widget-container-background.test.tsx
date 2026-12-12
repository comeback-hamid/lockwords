import type { WidgetProps } from '@/widgets/timeline';

// Build 17, item 123: Hamid's lock screen showed "!" and "Please adopt containerBackground API" in place of the
// widget. Since iOS 17 a widget of any size must say what its container background is, or iOS draws that note. The
// home screen sizes did; the two lock screen sizes did not. The widget's function comes to the app as its source, so
// the test runs that source with plain stand-ins (as widget-long-word.test.tsx does).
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

const word: WidgetProps = { kind: 'word', word: 'la cuenta', meaning: 'the bill', look: 1, kai: '', url: 'lockwords://review?first=1', plant: 'file:///w/plant-1.png' };
const empty: WidgetProps = { kind: 'empty', word: 'No hard words', meaning: 'Swipe left in Practice', look: 0, kai: '', url: 'lockwords://review' };
const env = (widgetFamily: string) => ({ widgetFamily, colorScheme: 'light', widgetRenderingMode: 'fullColor' });

describe.each(['accessoryInline', 'accessoryRectangular', 'systemSmall', 'systemMedium'])('%s widget', (family) => {
  test.each([
    ['a hard word', word],
    ['a hard word with a picture', { ...word, picture: 'file:///w/pic-1.png' }],
    ['no hard words', empty],
  ])('with %s, its outer view sets the widget container background', (_name, props) => {
    const root = widget(props, env(family));
    const background = (root.modifiers ?? []).find((m) => m.modifier === 'containerBackground');
    expect(background).toBeDefined();
    expect(background!.args[1]).toBe('widget');
  });
});

test('the lock screen sizes keep a clear background: iOS draws them over the wallpaper', () => {
  for (const family of ['accessoryInline', 'accessoryRectangular']) {
    const root = widget(word, env(family));
    const background = (root.modifiers ?? []).find((m) => m.modifier === 'containerBackground');
    expect(background?.args[0]).toBe('clear');
  }
});
