import { act, render, screen } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Platform, StyleSheet } from 'react-native';

import { Text } from '@/components/app-text';
import { isRtl, startsLeftToRight } from '@/components/chat/direction';
import { setLanguage } from '@/i18n';

// "Kai با AI کار می‌کنه" was drawn with its words in the wrong order on the page "Kai uses AI" (Hamid, 2026-12-15): the
// line begins with a Latin letter, and a centered text never said that it is read right to left.
const TITLE = 'Kai با AI کار می‌کنه';
const look = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style) ?? {};
const shown = (testID: string) => [screen.getByTestId(testID).props.children].flat().join('');

afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => setLanguage('en'));
});

it('a centered Persian line that begins with "Kai" is read right to left and stays centered', async () => {
  await render(<Text testID="t" style={{ textAlign: 'center' }}>{TITLE}</Text>);
  expect(look('t')).toMatchObject({ textAlign: 'center', writingDirection: 'rtl' });
});

it('so is a text with a side of its own (a row of an icon and its text)', async () => {
  await render(<Text testID="t" style={{ textAlign: 'right' }}>{TITLE}</Text>);
  expect(look('t')).toMatchObject({ textAlign: 'right', writingDirection: 'rtl' });
});

it('a centered English line, and a direction that was set by hand, stay as they are', async () => {
  await act(async () => setLanguage('fa'));
  await render(
    <>
      <Text testID="en" style={{ textAlign: 'center' }}>Kai uses AI</Text>
      <Text testID="own" style={{ textAlign: 'left', writingDirection: 'ltr' }}>{TITLE}</Text>
    </>,
  );
  expect(look('en').writingDirection).toBeUndefined();
  expect(look('own').writingDirection).toBe('ltr');
});

it('Android, which goes by the first letter, gets an invisible right-to-left letter in front, only where it is needed', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await render(
    <>
      <Text testID="kai" style={{ textAlign: 'center' }}>{TITLE}</Text>
      <Text testID="plain">ادامه</Text>
      <Text testID="en">Kai uses AI</Text>
    </>,
  );
  expect(shown('kai')).toBe(`‏${TITLE}`);
  expect(shown('plain')).toBe('ادامه');
  expect(shown('en')).toBe('Kai uses AI');
});

it('the iPhone gets the text as it is', async () => {
  await render(<Text testID="t">{TITLE}</Text>);
  expect(shown('t')).toBe(TITLE);
});

it('our own names do not make a line English', () => {
  for (const line of ['Kai يستخدم AI', 'Kai משתמש ב-AI', 'Kai میں AI ہے', 'Lockwords Pro قادم قريبًا']) expect([line, isRtl(line), startsLeftToRight(line)]).toEqual([line, true, true]);
  expect(isRtl('Hi سارا!')).toBe(false);
  expect(isRtl('Kai uses AI')).toBe(false);
});

// Every text of the four right-to-left languages that begins with a Latin letter must be seen as right to left.
it.each(['fa', 'ar', 'he', 'ur'])('%s: no text that begins with a Latin word is taken for English', (code) => {
  const texts = JSON.parse(readFileSync(join(__dirname, `../src/i18n/locales/${code}.json`), 'utf8')) as Record<string, string>;
  const wrong = Object.entries(texts).filter(([, text]) => typeof text === 'string' && startsLeftToRight(text.replace(/\{\w+\}/g, '1')) && !isRtl(text.replace(/\{\w+\}/g, '1')));
  expect(wrong).toEqual([]);
});
