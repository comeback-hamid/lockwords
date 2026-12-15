// V3 batch 7: dark mode. The colors come from the Figma variable collection "Paper notebook", mode Dark (6058:0),
// and follow the phone's setting.
import { act, render } from '@testing-library/react-native';
import { AppState, Appearance, Platform, type AppStateStatus, type ColorSchemeName } from 'react-native';

type Theme = typeof import('@/theme/theme');

/** Loads the theme as if the phone were in this mode when the app starts. */
function themeIn(mode: ColorSchemeName | null | undefined, os: string = Platform.OS): Theme {
  let theme!: Theme;
  jest.isolateModules(() => {
    const rn = require('react-native') as typeof import('react-native');
    jest.spyOn(rn.Appearance, 'getColorScheme').mockReturnValue(mode as ColorSchemeName);
    jest.replaceProperty(rn.Platform, 'OS', os as typeof Platform.OS);
    theme = require('@/theme/theme');
  });
  return theme;
}

afterEach(() => jest.restoreAllMocks());

describe('the colors follow the phone', () => {
  test('a phone in light mode gets the Figma Light colors (as before)', () => {
    const t = themeIn('light');
    expect(t.scheme).toBe('light');
    expect(t.colors.canvas).toBe('#f4eddc');
    expect(t.colors.surface).toBe('#fffdf7');
    expect(t.colors.text).toBe('#2a2a22');
    expect(t.colors.button).toBe('#356d31');
    expect(t.colors.white).toBe('#ffffff');
  });

  test("the Apple and Google buttons take the makers' own light and dark colors", () => {
    expect(themeIn('light').signIn).toEqual({ apple: { fill: '#000000', line: '#000000', text: '#ffffff' }, google: { fill: '#ffffff', line: '#747775', text: '#1f1f1f' } });
    expect(themeIn('dark').signIn).toEqual({ apple: { fill: '#ffffff', line: '#ffffff', text: '#000000' }, google: { fill: '#131314', line: '#8e918f', text: '#e3e3e3' } });
  });

  test('a phone in dark mode gets every Figma Dark color', () => {
    const t = themeIn('dark');
    expect(t.scheme).toBe('dark');
    expect(t.paper).toEqual(expect.objectContaining({ page: '#1b1d17', sheet: '#25281f', sunk: '#15170f', line: '#383a2e' }));
    expect(t.ink).toEqual(expect.objectContaining({ primary: '#f2ede0', secondary: '#cbc5b4', tertiary: '#a39e8f', onGreen: '#13200f' }));
    expect(t.green).toEqual({ forest: '#7dbb6f', deep: '#a9d69c', leaf: '#8cc873', pale: '#2f4229', mint: '#232f1e' });
    expect(t.terra).toEqual({ terracotta: '#e07a55', deep: '#f09b79', soft: '#4a2e24' });
    expect(t.ochre).toEqual({ ochre: '#e9b83a', butter: '#4a3d1c', deep: '#f2cf73' });
    expect(t.sky).toEqual({ drop: '#7fb4cc' });
  });

  test('on dark, the screen tokens point at the dark palette', () => {
    const t = themeIn('dark');
    expect(t.colors.canvas).toBe('#1b1d17');
    expect(t.colors.surface).toBe('#25281f');
    expect(t.colors.text).toBe('#f2ede0');
    expect(t.colors.muted).toBe('#a39e8f');
    expect(t.colors.button).toBe('#7dbb6f');
    expect(t.colors.hard).toBe('#e07a55');
    // Text and icons on a green or terracotta fill are dark on dark (Figma: ink/on-green), so they stay readable.
    expect(t.colors.white).toBe('#13200f');
    // Word pictures keep their own warm paper, as in Figma's dark Review page.
    expect(t.colors.pictureBackground).toBe('#fbf7ee');
    // A switch's knob while off is light on dark, so it shows on the gray track.
    expect(t.colors.knobOff).toBe('#a39e8f');
    expect(themeIn('light').colors.knobOff).toBe('#ffffff');
    // A shadow is black on dark: a light shadow would glow.
    expect(t.lift.shadowColor).toBe('#000000');
  });

  test('no phone setting (unspecified), or the browser, keeps the light colors', () => {
    expect(themeIn(undefined).scheme).toBe('light');
    expect(themeIn('dark', 'web').scheme).toBe('light');
  });
});

describe('a change of the phone setting while the app is open', () => {
  function setup(start: ColorSchemeName) {
    let scheme: ColorSchemeName = start;
    let onAppearance: (p: { colorScheme: ColorSchemeName }) => void = () => {};
    let onState: (s: AppStateStatus) => void = () => {};
    jest.spyOn(Appearance, 'getColorScheme').mockImplementation(() => scheme);
    jest.spyOn(Appearance, 'addChangeListener').mockImplementation((fn) => ((onAppearance = fn), { remove: () => {} }));
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, fn) => ((onState = fn), { remove: () => {} }));
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    const reload = jest.fn(async () => {});
    // The hook reads the phone's mode when it runs, so the normal module (and the one React) is enough.
    const mod = require('@/theme/follow-phone') as typeof import('@/theme/follow-phone');
    return {
      reload,
      mod,
      flip: (to: ColorSchemeName) => {
        scheme = to;
        onAppearance({ colorScheme: to });
      },
      goTo: (s: AppStateStatus) => {
        Object.defineProperty(AppState, 'currentState', { value: s, configurable: true });
        onState(s);
      },
    };
  }

  test('a new mode while the app is in front: the app starts again in the new colors', async () => {
    const s = setup('light');
    function Probe() {
      s.mod.useFollowPhoneScheme('light', s.reload);
      return null;
    }
    await render(<Probe />);
    await act(async () => s.flip('dark'));
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  test('the same mode again does nothing', async () => {
    const s = setup('dark');
    function Probe() {
      s.mod.useFollowPhoneScheme('dark', s.reload);
      return null;
    }
    await render(<Probe />);
    await act(async () => s.flip('dark'));
    expect(s.reload).not.toHaveBeenCalled();
  });

  test('iOS flips the mode for its app-switcher pictures while the app goes away: no restart then, only once it is back and the mode really changed', async () => {
    const s = setup('light');
    function Probe() {
      s.mod.useFollowPhoneScheme('light', s.reload);
      return null;
    }
    await render(<Probe />);
    await act(async () => {
      s.goTo('background');
      s.flip('dark');
      s.flip('light');
    });
    expect(s.reload).not.toHaveBeenCalled();
    await act(async () => s.goTo('active'));
    expect(s.reload).not.toHaveBeenCalled();
    await act(async () => {
      s.goTo('background');
      s.flip('dark');
      s.goTo('active');
    });
    expect(s.reload).toHaveBeenCalledTimes(1);
  });
});
