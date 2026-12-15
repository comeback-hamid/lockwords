import { act, render, screen } from '@testing-library/react-native';

import { setLanguage } from '@/i18n';
import en from '@/i18n/en.json';
import { locales } from '@/i18n/locales';
import { readPhotos } from '@/paywall/photos-read';
import { Testimonials } from '@/paywall/testimonials';

// Hamid, 2026-12-15: the line is only name · country + flag, in every language, never cut; the photos, not the letters.
const PHOTO = 'data:image/jpeg;base64,/9gBAg==';

test('name, country and flag on one short line, never cut', async () => {
  await render(<Testimonials />);
  for (const who of ['Yi-Ting · Taiwan 🇹🇼', 'Lucas · Brazil 🇧🇷', 'Sofia · Spain 🇪🇸']) expect(screen.getByText(who).props.numberOfLines).toBeUndefined();
});

test('every language: one dot, the flag last, and short enough for the card', () => {
  const all = [en, ...Object.values(locales)] as Record<string, string>[];
  expect(all).toHaveLength(25);
  for (const texts of all)
    for (const [id, flag] of [['mina', '🇹🇼'], ['lucas', '🇧🇷'], ['sofia', '🇪🇸']] as const) {
      const who = texts[`paywall.quote.${id}Who`]!;
      expect(who.split(' · ')).toHaveLength(2);
      expect(who.endsWith(` ${flag}`)).toBe(true);
      expect(Array.from(who).length).toBeLessThan(30);
    }
});

test('the photo where the build has one, the first letter where it has none', async () => {
  await render(<Testimonials photos={{ mina: PHOTO }} />);
  expect(screen.getByTestId('paywall-photo-mina', { includeHiddenElements: true })).toHaveProp('source', { uri: PHOTO });
  expect(screen.queryByText('Y', { includeHiddenElements: true })).toBeNull();
  expect(screen.getByText('L', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId('paywall-photo-lucas', { includeHiddenElements: true })).toBeNull();
});

test('a wrong or empty build setting never breaks the page: no photo', () => {
  for (const bad of [undefined, '', '{}', 'null', '{oops', '{"mina":7}', '{"mina":"https://example.com/a.jpg"}']) expect(readPhotos(bad)).toEqual({});
  expect(readPhotos(JSON.stringify({ mina: PHOTO, lucas: 1 }))).toEqual({ mina: PHOTO });
});

test('in Persian the circle stands next to its name, on the right', async () => {
  await act(async () => setLanguage('fa'));
  await render(<Testimonials />);
  expect(screen.getByTestId('paywall-who-mina')).toHaveStyle({ flexDirection: 'row-reverse' });
  expect(screen.getByText('یی‌تینگ · تایوان 🇹🇼')).toBeTruthy();
  await act(async () => setLanguage('en'));
});
