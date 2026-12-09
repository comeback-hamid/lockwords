import { render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import type { Estimate } from '@/api/client';
import EstimateScreen from '@/app/onboarding/estimate';
import { api } from '@/auth/boot';
import { levelStage } from '@/onboarding/level-stage';
import { resetAnswers, setAnswers } from '@/onboarding/store';
import { colors, type } from '@/theme/theme';

// Figma V3 O7 (6062:16102), O7b (6062:16193), O7c (6062:16273).
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { fetchEstimate: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const all = { includeHiddenElements: true };
const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};
const result = (over: Partial<Estimate> = {}): Estimate => ({ words: 1800, outOf: 5000, plus: false, cefr: 'A2', startingFresh: false, reliable: true, fakesTicked: 0, ...over });

beforeEach(() => {
  resetAnswers();
  setAnswers({ learning: { code: 'es', name: 'Spanish' }, level: 'some_basics', known: { A: ['hola'], B: [], C: [] } });
});

test('O7: "≈ 1,800" is one green Paper/Big number line', async () => {
  jest.mocked(api.fetchEstimate).mockResolvedValue(result());
  await render(<EstimateScreen />);
  const number = await screen.findByText('1,800', {}, { timeout: 3000 });
  const approx = screen.getByText('≈');
  for (const t of [number, approx]) {
    expect(flat(t.props.style).fontSize).toBe(type.bigNumber.fontSize);
    expect(flat(t.props.style).color).toBe(colors.button);
  }
});

test('O7: the level is a mint pill with a plant and bold green text', async () => {
  jest.mocked(api.fetchEstimate).mockResolvedValue(result());
  await render(<EstimateScreen />);
  const label = await screen.findByText('About level A2');
  expect(flat(label.props.style).fontFamily).toBe(type.bodyStrong.fontFamily);
  expect(flat(label.props.style).color).toBe(colors.greenText);
  expect(screen.getByTestId('estimate-level-plant', all)).toBeTruthy();
});

test('O7b: a seed under the fresh-start line', async () => {
  jest.mocked(api.fetchEstimate).mockResolvedValue(result({ words: 0, cefr: 'A1', startingFresh: true }));
  await render(<EstimateScreen />);
  await screen.findByText('You’re starting fresh');
  expect(screen.getByTestId('estimate-seed', all)).toBeTruthy();
});

test('O7c: the title and line are centered', async () => {
  jest.mocked(api.fetchEstimate).mockResolvedValue(result({ reliable: false, fakesTicked: 9 }));
  await render(<EstimateScreen />);
  const title = await screen.findByText('Were you guessing?');
  expect(flat(title.props.style).textAlign).toBe('center');
  expect(flat(screen.getByText(/You tapped 9 made-up words/).props.style).textAlign).toBe('center');
});

test('O7c: the line is the short Figma line', async () => {
  jest.mocked(api.fetchEstimate).mockResolvedValue(result({ reliable: false, fakesTicked: 9 }));
  await render(<EstimateScreen />);
  expect(await screen.findByText('You tapped 9 made-up words.')).toBeOnTheScreen();
});

test('levelStage: a higher level is a bigger plant', () => {
  expect(['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', '?'].map(levelStage)).toEqual([0, 1, 2, 3, 4, 5, 5, 0]);
});
