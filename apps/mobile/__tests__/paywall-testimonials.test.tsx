import { act, render, screen } from '@testing-library/react-native';

import { setLanguage } from '@/i18n';
import en from '@/i18n/en.json';
import { locales } from '@/i18n/locales';
import { Testimonials, twoLines } from '@/paywall/testimonials';

// 2026-12-15: "Learning Engli…" was cut on a normal iPhone. The line under a quote is never cut, in any language.
test('who and where on the first line, what they learn on the second; never cut', async () => {
  await render(<Testimonials />);
  const line = screen.getByText('Mina · Taiwan 🇹🇼\nLearning English');
  expect(line.props.numberOfLines).toBeUndefined();
});

test('every language has the two parts', () => {
  const all = [en, ...Object.values(locales)] as Record<string, string>[];
  expect(all.length).toBeGreaterThanOrEqual(24);
  for (const texts of all) for (const id of ['mina', 'lucas', 'sofia']) expect(twoLines(texts[`paywall.quote.${id}Who`]!).split('\n')).toHaveLength(2);
});

test('in Persian the circle stands next to its name, on the right', async () => {
  await act(async () => setLanguage('fa'));
  await render(<Testimonials />);
  expect(screen.getByTestId('paywall-who-mina')).toHaveStyle({ flexDirection: 'row-reverse' });
  await act(async () => setLanguage('en'));
});
