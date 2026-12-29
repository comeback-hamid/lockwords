import { act, render, screen } from '@testing-library/react-native';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Platform, StyleSheet, type StyleProp, type TextStyle } from 'react-native';

import { Text } from '@/components/app-text';
import { addLanguage, setLanguage, useT } from '@/i18n';
import { handLean, type } from '@/theme/theme';

afterEach(async () => {
  await act(async () => setLanguage('en'));
});

const styleOf = (text: string): TextStyle => StyleSheet.flatten(screen.getByText(text).props.style as StyleProp<TextStyle>) ?? {};
const Title = ({ center }: { center?: boolean }) => <Text style={[type.title, center && { textAlign: 'center' }]}>{useT()('common.continue')}</Text>;

describe('Text', () => {
  it('leaves English as it is', async () => {
    await render(<Title />);
    const style = styleOf('Continue');
    expect(style.textAlign).toBeUndefined();
    expect(style.fontFamily).toBe(StyleSheet.flatten(type.title)?.fontFamily);
  });

  it('right-aligns Persian and draws it in Vazirmatn', async () => {
    addLanguage('fa', { 'common.continue': 'ادامه' });
    await render(<Title />);
    await act(async () => setLanguage('fa'));
    const style = styleOf('ادامه');
    expect(style.textAlign).toBe('right');
    expect(style.writingDirection).toBe('rtl');
    expect(style.fontFamily).toMatch(/^Vazirmatn/);
  });

  it('draws a small Persian label in Vazirmatn with no letter spacing (joined letters stay joined)', async () => {
    await render(<Text style={type.label}>تنظیمات</Text>);
    const style = styleOf('تنظیمات');
    expect(style.fontFamily).toBe('Vazirmatn_500Medium');
    expect(style.letterSpacing).toBe(0);
  });

  it('keeps centered text centered', async () => {
    addLanguage('fa', { 'common.continue': 'ادامه' });
    await act(async () => setLanguage('fa'));
    await render(<Title center />);
    expect(styleOf('ادامه').textAlign).toBe('center');
  });

  it('right-aligns an English text in a Persian app without turning its direction', async () => {
    addLanguage('fa', {});
    await act(async () => setLanguage('fa'));
    await render(<Text>Lockwords.</Text>);
    const style = styleOf('Lockwords.');
    expect(style.textAlign).toBe('right');
    expect(style.writingDirection).toBeUndefined();
  });

  it("draws Russian in the phone's font, left-aligned", async () => {
    addLanguage('ru', { 'common.continue': 'Далее' });
    await act(async () => setLanguage('ru'));
    await render(<Title />);
    const style = styleOf('Далее');
    expect(style.textAlign).toBeUndefined();
    expect(style.fontFamily).not.toBe(StyleSheet.flatten(type.title)?.fontFamily);
  });

  // Hebrew is an app language since 2026-12-09: right to left like Persian, but in the phone's own Hebrew font.
  it("right-aligns Hebrew and draws it in the phone's font, never Vazirmatn", async () => {
    await render(<Title />);
    await act(async () => setLanguage('he')); // the real file, src/i18n/locales/he.json
    const style = styleOf('המשך');
    expect(style.textAlign).toBe('right');
    expect(style.writingDirection).toBe('rtl');
    expect(style.fontFamily).not.toMatch(/Vazirmatn|MonaSans/);
    expect(style.letterSpacing).toBe(0);
  });

  it('right-aligns an English text in a Hebrew app, and keeps centered text centered', async () => {
    await act(async () => setLanguage('he'));
    await render(
      <>
        <Text>Lockwords.</Text>
        <Title center />
      </>,
    );
    expect(styleOf('Lockwords.').textAlign).toBe('right');
    expect(styleOf('Lockwords.').writingDirection).toBeUndefined();
    expect(styleOf('המשך').textAlign).toBe('center');
  });

  it('a Hebrew text in an English app (a translation from the server) is right-aligned', async () => {
    await render(<Text style={type.body}>מה תרצה ללמוד היום?</Text>);
    expect(styleOf('מה תרצה ללמוד היום?')).toMatchObject({ textAlign: 'right', writingDirection: 'rtl' });
  });

  it('leaves Dutch, Malay and Traditional Chinese left-aligned', async () => {
    await render(<Title />);
    for (const [code, text] of [['nl', 'Doorgaan'], ['ms', 'Teruskan'], ['zh-Hant', '繼續']] as const) {
      await act(async () => setLanguage(code));
      expect([code, styleOf(text).textAlign]).toEqual([code, undefined]);
    }
    expect(styleOf('繼續').fontFamily).not.toMatch(/Vazirmatn|MonaSans/);
  });
});

describe('screens', () => {
  // These draw text by their own rules, or cannot import app code.
  const SKIP = [/components\/app-text\.tsx$/, /components\/lang-text\.tsx$/, /\.web\.tsx$/, /src\/platform\//, /src\/widgets\//];
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx$/.test(f.name) ? [join(dir, f.name)] : []));

  it('take Text from @/components/app-text, so every app text is right-aligned in Persian', () => {
    const wrong = files(join(__dirname, '../src'))
      .filter((file) => !SKIP.some((skip) => skip.test(file)))
      .filter((file) => /import \{[^}]*\bText\b[^}]*\} from ['"]react-native['"]/.test(readFileSync(file, 'utf8')));
    expect(wrong.map((file) => file.split('/src/')[1])).toEqual([]);
  });
});

describe('Text in the hand font (Caveat)', () => {
  // Caveat leans right: iOS cut the last letter of "Day 1 done!" and "Keep it going?" (walkthrough 2026-12-08).
  it('gives a hand-font text room on both sides, so its last letter is not cut and centering stays', async () => {
    await render(<Text style={type.handTitle}>Day 1 done!</Text>);
    const style = styleOf('Day 1 done!');
    expect(style.paddingHorizontal).toBe(Math.ceil(40 * handLean));
  });

  it('keeps a hand-font text’s own padding', async () => {
    await render(<Text style={[type.hand, { paddingHorizontal: 32 }]}>Hi</Text>);
    expect(styleOf('Hi').paddingHorizontal).toBe(32);
  });

  it('on Android the room is inside the text: Android cuts the ink at the text, not at its padding (2026-12-29)', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await render(<Text testID="hand" style={type.handTitle}>Day {1} done!</Text>);
      const text = screen.getByTestId('hand');
      expect(text).toHaveTextContent('\u00A0Day 1 done!\u00A0', { normalizer: (s: string) => s } as never);
      expect(StyleSheet.flatten(text.props.style as StyleProp<TextStyle>)?.paddingHorizontal).toBeUndefined();
      expect(text.props.accessibilityLabel).toBe('Day 1 done!');
      await render(<Text testID="own" style={[type.hand, { paddingHorizontal: 32 }]}>Hi</Text>); // a padding of its own does not help there
      expect(screen.getByTestId('own')).toHaveTextContent('\u00A0Hi\u00A0', { normalizer: (s: string) => s } as never);
      expect(StyleSheet.flatten(screen.getByTestId('own').props.style as StyleProp<TextStyle>)?.paddingHorizontal).toBe(32);
      await render(<Text testID="plain" style={type.title}>Plain</Text>);
      expect(screen.getByTestId('plain').props.children).toBe('Plain');
      expect(screen.getByTestId('plain').props.accessibilityLabel).toBeUndefined();
    } finally {
      os.restore();
    }
  });

  it('adds nothing to other fonts', async () => {
    await render(<Text style={type.title}>Plain</Text>);
    expect(styleOf('Plain').paddingHorizontal).toBeUndefined();
  });
});
