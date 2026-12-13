import { render, screen } from '@testing-library/react-native';

import { ClockRow } from '@/practice/clock-row';
import { resetPractice, setPracticeMinutes, setSessionSecondsForTests } from '@/practice/session';
import { colors } from '@/theme/theme';

// The practice clock's look (Hamid, 2026-12-13: "it should look like a clock that has a circle inside that's filling to
// a full circle"): a round clock face with an outline, and an inner disc that fills clockwise from 12 o'clock to a full
// circle at the day's minutes, next to "m:ss".
jest.mock('@/auth/boot', () => ({ api: { savePracticeTime: jest.fn(async () => ({})) } }));
jest.mock('@/platform/key-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));

// react-native-svg hands colors on as numbers (0xAARRGGBB).
const svgColor = (hex: string) => ({ payload: 0xff000000 + parseInt(hex.slice(1), 16), type: 0 });

beforeEach(() => {
  resetPractice();
  setPracticeMinutes(4);
});

test('0:00: the clock face with its outline, nothing filled yet', async () => {
  await render(<ClockRow />);
  expect(screen.getByText('0:00')).toBeOnTheScreen();
  const face = screen.getByTestId('practice-clock-face');
  expect(face.props.stroke).toEqual(svgColor(colors.text));
  expect(face.props.strokeWidth).toBeGreaterThan(0);
  expect(screen.queryByTestId('practice-clock-fill')).toBeNull();
});

test('halfway: the inner disc fills clockwise from 12 o’clock to 6 o’clock', async () => {
  setSessionSecondsForTests(120);
  await render(<ClockRow />);
  expect(screen.getByText('2:00')).toBeOnTheScreen();
  const fill = screen.getByTestId('practice-clock-fill');
  expect(fill.props.fill).toEqual(svgColor(colors.button));
  const d: string = fill.props.d;
  const [cx, cy] = d.slice(1).split(' L')[0].split(' ').map(Number);
  const top = Number(d.split(' L')[1].split(' ')[1]);
  expect(top).toBeLessThan(cy); // starts straight up: 12 o'clock
  expect(d).toMatch(/A[\d.]+ [\d.]+ 0 0 1 /); // clockwise (sweep 1), the short way: half or less
  const end = d.split(' ').slice(-3, -1).map(Number);
  expect(end[0]).toBeCloseTo(cx, 3); // ends straight down: 6 o'clock
  expect(end[1]).toBeGreaterThan(cy);
});

test('the goal reached: a full inner disc', async () => {
  setSessionSecondsForTests(240);
  await render(<ClockRow />);
  expect(screen.getByText('4:00')).toBeOnTheScreen();
  expect(screen.getByTestId('practice-clock-full').props.fill).toEqual(svgColor(colors.button));
});
