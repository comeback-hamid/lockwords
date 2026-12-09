import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import LearningScreen from '@/app/onboarding/learning';
import { api } from '@/auth/boot';
import { resetAnswers } from '@/onboarding/store';
import { colors } from '@/theme/theme';

// Figma V3 O1 (6062:10232) and O1b Did you mean (6062:10351).
const mockRouter = { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { checkLanguage: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const flat = (s: unknown): ViewStyle & TextStyle => StyleSheet.flatten(s as StyleProp<ViewStyle & TextStyle>) ?? {};

beforeEach(() => {
  resetAnswers();
  jest.clearAllMocks();
});

test('O1 has a back arrow when there is a page to go back to (the intro cards)', async () => {
  await render(<LearningScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(mockRouter.back).toHaveBeenCalled();
});

test('O1 has no back arrow when it is the first page (a learner who comes back)', async () => {
  mockRouter.canGoBack.mockReturnValue(false);
  await render(<LearningScreen />);
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  mockRouter.canGoBack.mockReturnValue(true);
});

test('O1 has the account link under Continue; it opens "Welcome back" (Figma O0-L), not the Profile log in (P3)', async () => {
  await render(<LearningScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'I already have an account' }));
  expect(mockRouter.push).toHaveBeenCalledWith('/welcome-back');
});

test('Did you mean: "Yes, Spanish" is a white button with dark text, no green edge', async () => {
  jest.mocked(api.checkLanguage).mockResolvedValue({ result: 'suggestion', language: { code: 'es', name: 'Spanish', listed: true } });
  await render(<LearningScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Other' }));
  await fireEvent.changeText(screen.getByLabelText('Language name'), 'spansh');
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  const yes = await screen.findByRole('button', { name: 'Yes, Spanish' });
  const box = flat(yes.props.style);
  expect(box.backgroundColor).toBe(colors.surface);
  expect(box.borderWidth ?? 0).toBe(0);
  expect(flat(screen.getByText('Yes, Spanish').props.style).color).toBe(colors.text);
});
