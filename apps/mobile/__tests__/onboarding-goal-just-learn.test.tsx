import { fireEvent, render, screen } from '@testing-library/react-native';

import GoalScreen from '@/app/onboarding/goal';
import { getAnswers, resetAnswers } from '@/onboarding/store';
import { goalLine } from '@/profile/texts';
import { translatorFor } from '@/i18n';

// Hamid, 2026-12-14: "School" is now "Education" (the id stays `school`, so saved answers still work), and a new
// answer for people with no special reason, "I just want to learn a new language" (`just_learn`), just before Other.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { saveProfile: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(() => {
  resetAnswers();
  jest.clearAllMocks();
});

test('the answers, in order: Education in place of School, the new one just before Other', async () => {
  await render(<GoalScreen />);
  const names = screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel);
  expect(names).toEqual(['Travel', 'Work', 'Move abroad', 'Family & friends', 'Keep my brain active', 'Education', 'Pass an exam', 'I just want to learn a new language', 'Other']);
});

test('picking the new answer saves just_learn and goes on to the language apps question', async () => {
  await render(<GoalScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'I just want to learn a new language' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(getAnswers()).toMatchObject({ goal: 'just_learn' });
  expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/language-apps');
});

test('Education still saves school', async () => {
  await render(<GoalScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Education' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(getAnswers()).toMatchObject({ goal: 'school' });
});

test('Profile shows the new goal and Education by their names', () => {
  expect(goalLine({ goal: 'just_learn', goalOther: null }, translatorFor('en'))).toBe('I just want to learn a new language');
  expect(goalLine({ goal: 'school', goalOther: null }, translatorFor('en'))).toBe('Education');
});
