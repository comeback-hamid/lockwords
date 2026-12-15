import { act, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet, type ViewStyle } from 'react-native';

import { setLanguage } from '@/i18n';
import { SpellBody } from '@/review/practice-cards';

jest.mock('@/review/speak', () => ({ sayWord: jest.fn() }));

// Hamid's phone, 2026-12-15: a Persian phone mirrors every row, so "name" was drawn as "me · na". The boxes and the
// tiles of a word follow the word's own direction, whatever the language of the app and of the phone.
const rowsOf = (prefix: string) => {
  const rows = new Set(screen.getAllByTestId(new RegExp(`^${prefix}-\\d+$`)).map((box) => box.parent!));
  return [...rows].map((row) => StyleSheet.flatten(row.props.style) as ViewStyle);
};
const draw = (word: string) => render(<SpellBody word={word} top={false} done={false} onDone={() => {}} />);

afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => setLanguage('en'));
});

test.each(['en', 'fa', 'ar'])('app in %s: an English word runs left to right, an Arabic one right to left', async (language) => {
  await act(async () => setLanguage(language));
  const view = await draw('name');
  for (const row of [...rowsOf('spell-slot'), ...rowsOf('spell-tile')]) expect(row).toMatchObject({ flexDirection: 'row', direction: 'ltr' });
  await view.unmount();
  await draw('مدرسة');
  for (const row of [...rowsOf('spell-slot'), ...rowsOf('spell-tile')]) expect(row).toMatchObject({ flexDirection: 'row', direction: 'rtl' });
});

// react-native-web has no `direction` style, and our page is never mirrored: there the row itself is turned.
test('in a browser the row of an Arabic word is turned by its flex direction', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  const view = await draw('مدرسة');
  for (const row of [...rowsOf('spell-slot'), ...rowsOf('spell-tile')]) expect(row.flexDirection).toBe('row-reverse');
  await view.unmount();
  await draw('name');
  for (const row of [...rowsOf('spell-slot'), ...rowsOf('spell-tile')]) expect(row.flexDirection).toBe('row');
});
