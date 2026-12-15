import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nManager, Platform, StyleSheet, Text as NativeText, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import CardsScreen from '@/app/onboarding/cards';
import { Text } from '@/components/app-text';
import { directionStyle, headingSide } from '@/components/chat/direction';
import { Icon } from '@/components/icon';
import { OptionBox } from '@/components/option-box';
import { useRowSide } from '@/components/row-side';
import { SwipeRow } from '@/decks/swipe-row';
import { setLanguage } from '@/i18n';
import { Confetti } from '@/review/confetti';
import { NO_PULL, SwipeTint } from '@/review/swipe-tint';
import { makeMutable } from 'react-native-reanimated';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// An Android phone in Persian, Arabic, Urdu or Hebrew mirrors every page by itself (Hamid, 2026-12-15: those menus are
// right). There `left` means right, `row` runs from the right and `textAlign: 'right'` is drawn on the left. What we
// turn ourselves was turned twice: titles stood on the left, icons on the wrong side. Whatever we place by hand says
// `direction: 'ltr'`, so it is placed once, on every phone.
const flat = (style: unknown) => (StyleSheet.flatten(style as StyleProp<ViewStyle & TextStyle>) ?? {}) as ViewStyle & TextStyle & { direction?: string };
const rootStyle = () => (screen.toJSON() as unknown as { props: { style: unknown } }).props.style;

afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => setLanguage('en'));
});

test('a Persian text says which side is right', async () => {
  await render(<Text>سلام دنیا</Text>);
  expect(flat(screen.getByText('سلام دنیا').props.style)).toMatchObject({ textAlign: 'right', direction: 'ltr' });
});

test('an English text in a Persian app too; an English text in an English app is left alone', async () => {
  await render(<Text>Hello</Text>);
  expect(flat(screen.getByText('Hello').props.style).direction).toBeUndefined();
  await act(async () => setLanguage('fa'));
  expect(flat(screen.getByText('Hello').props.style)).toMatchObject({ textAlign: 'right', direction: 'ltr' });
});

test('a chat text stands on the side of its own script', () => {
  expect(directionStyle('سلام')).toMatchObject({ textAlign: 'right', direction: 'ltr' });
  expect(directionStyle('Hello')).toMatchObject({ textAlign: 'left', direction: 'ltr' });
});

// Under the word of a card stand the page's own lines ("What does it mean?"), on the side where the page starts.
test('the word of a card starts where the page starts; a Persian word stands on the right', () => {
  expect(headingSide('name')).toEqual({ textAlign: 'left', writingDirection: 'ltr' });
  expect(headingSide('سلام')).toMatchObject({ textAlign: 'right', direction: 'ltr' });
});

test.each([['en', 'row', 'left'], ['fa', 'row-reverse', 'right']] as const)('app in %s: an option row is turned once', async (language, row, side) => {
  await act(async () => setLanguage(language));
  await render(<OptionBox options={[{ value: 'a', label: 'A1' }]} value={null} onChange={() => {}} />);
  expect(flat(screen.getByTestId('option-a').props.style)).toMatchObject({ flexDirection: row, direction: 'ltr' });
  expect(flat(screen.getByText('A1').props.style)).toMatchObject({ textAlign: side, direction: 'ltr' });
});

// react-native-web does not know `direction` and never mirrors our page.
test('a browser gets no direction', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  const Row = () => <NativeText testID="row" style={[useRowSide().row as TextStyle, directionStyle('سلام')]} />;
  await render(<Row />);
  expect(flat(screen.getByTestId('row').props.style).direction).toBeUndefined();
});

test.each([[false, undefined], [true, [{ scaleX: -1 }]]])('mirrored phone %s: the back arrow and the arrow of a row point to the side they stand on', async (mirrored, transform) => {
  const before = I18nManager.isRTL;
  I18nManager.isRTL = mirrored;
  try {
    await render(<Icon name="back" size={24} color="black" />);
    expect(flat(rootStyle()).transform).toEqual(transform);
    await render(<Icon name="next" color="black" />);
    expect(flat(rootStyle()).transform).toEqual(transform);
    await render(<Icon name="check" color="black" />);
    expect(flat(rootStyle()).transform).toBeUndefined();
  } finally {
    I18nManager.isRTL = before;
  }
});

// A swipe never turns around: to the left is Hard and opens Delete, to the right is Got it.
const directionOver = (id: string) => {
  for (let at = screen.getByTestId(id, { includeHiddenElements: true }).parent; at; at = at.parent) if (flat(at.props.style).direction) return flat(at.props.style).direction;
  return undefined;
};
test('the colors of a swipe stay on their side', async () => {
  await render(<SwipeTint pull={makeMutable(NO_PULL)} />);
  expect(directionOver('tint-hard')).toBe('ltr');
  expect(directionOver('tint-got-it')).toBe('ltr');
});

test('Delete stays behind the right end of a row; the row itself follows the page', async () => {
  await render(
    <SwipeRow label="a word" deleteLabel="Delete a word" open onOpen={() => {}} onClose={() => {}} onDelete={() => {}}>
      <NativeText testID="inside">x</NativeText>
    </SwipeRow>,
  );
  expect(directionOver('swipe-row-delete')).toBe('ltr');
  expect(directionOver('inside')).toBeUndefined();
});

test('the confetti starts where it is drawn', async () => {
  await render(<Confetti />);
  expect(flat(rootStyle()).direction).toBe('ltr');
});

// The scroll offset counts from the left, and a mirrored phone puts the first card most to the right: Next went to the
// wrong card and the plants were never shown.
test.each([[false, [400, 800, 1200]], [true, [800, 400, 0]]] as const)('mirrored phone %s: the intro cards are 1, 2, 3, 4', async (mirrored, offsets) => {
  const before = I18nManager.isRTL;
  I18nManager.isRTL = mirrored;
  try {
    await render(<CardsScreen />);
    const list = screen.getByTestId('intro-cards');
    await fireEvent(list, 'layout', { nativeEvent: { layout: { width: 400, height: 800 } } });
    for (const [i, x] of offsets.entries()) {
      await fireEvent(list, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x, y: 0 } } });
      expect(screen.getByLabelText(`Page ${i + 2} of 4`)).toBeOnTheScreen();
    }
  } finally {
    I18nManager.isRTL = before;
  }
});
