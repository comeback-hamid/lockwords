// The config plugin that keeps the last word of a short text on Android 15 and newer (plugins/with-android-text-width.js).
import appJson from '../app.json';

type Item = { $: { name: string }; _: string };
type Style = { $: { name: string; parent?: string }; item?: Item[] };
type Styles = { resources: { style?: Style[] } };
const { sameWidthRule } = require('../plugins/with-android-text-width') as { sameWidthRule: (styles: Styles) => Styles };

const STYLES: Styles = {
  resources: {
    style: [
      { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [{ $: { name: 'colorPrimary' }, _: '@color/colorPrimary' }] },
      { $: { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' }, item: [{ $: { name: 'postSplashScreenTheme' }, _: '@style/AppTheme' }] },
    ],
  },
};
const named = (styles: Styles, name: string) => styles.resources.style!.filter((s) => s.$.name === name);

describe('with-android-text-width', () => {
  it('is one of the app’s plugins', () => {
    expect(appJson.expo.plugins).toContain('./plugins/with-android-text-width');
  });

  it('gives every text view of the app a style that does not break lines by the ink of the letters', () => {
    const out = sameWidthRule(STYLES);
    const [theme] = named(out, 'AppTheme');
    expect(theme.item).toEqual([
      { $: { name: 'colorPrimary' }, _: '@color/colorPrimary' },
      { $: { name: 'android:textViewStyle' }, _: '@style/LockwordsText' },
    ]);
    const [text] = named(out, 'LockwordsText');
    expect(text.$.parent).toBe('Widget.AppCompat.TextView');
    expect(text.item).toEqual([{ $: { name: 'android:useBoundsForWidth' }, _: 'false' }]);
    expect(named(out, 'Theme.App.SplashScreen')).toEqual(named(STYLES, 'Theme.App.SplashScreen'));
  });

  it('writes its style once, also when prebuild runs twice', () => {
    const once = sameWidthRule(STYLES);
    expect(sameWidthRule(once)).toEqual(once);
  });

  it('says so when the app has no AppTheme', () => {
    expect(() => sameWidthRule({ resources: {} })).toThrow('no AppTheme');
  });
});
