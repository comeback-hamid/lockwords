import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import ExamScreen from '@/app/onboarding/exam';
import WordTestScreen from '@/app/onboarding/word-test';
import WordsADayScreen from '@/app/onboarding/words-a-day';
import { api } from '@/auth/boot';
import { CodeBadge } from '@/components/option-box';
import { resetAnswers, setAnswers } from '@/onboarding/store';
import { colors, green } from '@/theme/theme';

// Figma V3: code tag (O1, O1c), word chip (O4 Chip/Selected), O8c "Other" with a pencil, O9 note centered.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({ page: 'A' }) }));
jest.mock('@/auth/boot', () => ({ api: { fetchWordTest: jest.fn(), saveProfile: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const all = { includeHiddenElements: true };
const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};

beforeEach(() => {
  resetAnswers();
  setAnswers({ learning: { code: 'es', name: 'Spanish' }, level: 'some_basics' });
});

test('code tag: a filled beige tag, pale green when picked, no edge', async () => {
  await render(<CodeBadge code="es" selected={false} />);
  let tag = flat(screen.getByTestId('code-tag').props.style);
  expect(tag.backgroundColor).toBe(colors.chip);
  expect(tag.borderWidth ?? 0).toBe(0);
  expect([tag.width, tag.height]).toEqual([36, 26]);
  await render(<CodeBadge code="es" selected />);
  tag = flat(screen.getByTestId('code-tag').props.style);
  expect(tag.backgroundColor).toBe(green.pale);
});

test('a picked word chip is pale green with a 1.5 pt forest edge', async () => {
  jest.mocked(api.fetchWordTest).mockResolvedValue({ supported: true, madeUp: true, pages: { A: [{ w: 'hola' }], B: [], C: [], D: [] } });
  await render(<WordTestScreen />);
  const chip = await screen.findByRole('checkbox', { name: 'hola' });
  await fireEvent.press(chip);
  const on = flat(screen.getByRole('checkbox', { name: 'hola' }).props.style);
  expect(on.borderWidth).toBe(1.5);
  expect(on.borderColor).toBe(colors.button);
  expect(on.backgroundColor).toBe(green.pale);
  expect(flat(screen.getByText('hola').props.style).color).toBe(colors.button);
});

test('O8c: "Other" has the pencil', async () => {
  await render(<ExamScreen />);
  expect(screen.getByTestId('exam-other-pencil', all)).toBeTruthy();
});

test('O9: the note is centered', async () => {
  await render(<WordsADayScreen />);
  expect(flat(screen.getByText('You can change this later in Profile.').props.style).textAlign).toBe('center');
});
