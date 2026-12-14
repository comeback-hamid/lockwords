import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { Plan, ProfileView } from '@/api/client';
import MinutesScreen from '@/app/onboarding/minutes';
import ProfileScreen from '@/app/profile';
import { api } from '@/auth/boot';
import { PlanBox } from '@/components/chat/plan-box';
import { setLanguage } from '@/i18n';
import { afterGoal, profileBody, stepFor } from '@/onboarding/flow';
import { getAnswers, resetAnswers, setAnswers } from '@/onboarding/store';
import { REMINDER_TEMPLATES, reminderTemplate, reminderText } from '@/notifications/rules';
import { setReminderMinutes } from '@/notifications/sync';

// b20-practice-minutes, app part 2A (Hamid, 2026-12-12): a daily MINIMUM of practice minutes replaces words a day in
// onboarding, on Profile, in the plan box and in the reminder texts.
let mockParams: { n?: string } = {};
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, router: { navigate: jest.fn() }, useLocalSearchParams: () => mockParams, useFocusEffect: (f: () => void) => require('react').useEffect(f, []) }));
jest.mock('@/auth/boot', () => ({ api: { saveProfile: jest.fn(), saveChat: jest.fn(), fetchProfile: jest.fn(), fetchMemory: jest.fn(), fetchKaiChat: jest.fn(), saveDailyMinutes: jest.fn() } }));
jest.mock('@/review/speech-language', () => ({ saveSpeechLanguage: jest.fn(async () => {}) }));
jest.mock('@/notifications/sync', () => ({ ...jest.requireActual('@/notifications/sync'), setReminderMinutes: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const answers = () => setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'es', name: 'Spanish' }, level: 'intermediate', goal: 'work' });

beforeEach(() => {
  jest.clearAllMocks();
  resetAnswers();
  setLanguage('en');
  mockParams = {};
  mockApi.saveProfile.mockImplementation(async (p) => p);
  mockApi.saveChat.mockImplementation(async (c) => c);
});

describe('the flow', () => {
  test('every goal goes on to the minutes question, which keeps the old step number (9)', () => {
    expect(afterGoal('work')).toBe('/onboarding/minutes');
    expect(afterGoal('exam')).toBe('/onboarding/exam');
    expect(stepFor('minutes')).toBe(9);
  });

  test('the profile sends the minutes and no words a day (the server keeps 10)', () => {
    answers();
    setAnswers({ dailyMinutes: 3 });
    const body = profileBody(getAnswers());
    expect(body.dailyMinutes).toBe(3);
    expect(body).not.toHaveProperty('wordsPerDay');
  });
});

describe('the minutes page', () => {
  // Hamid, 2026-12-14: the page is the 2-minute promise (it was "Just 2 minutes a day?" with only yes). Its own states
  // are in onboarding-promise.test.tsx; here: still one page, 2 minutes, saved with the profile.
  const promise = async () => {
    await fireEvent.changeText(screen.getByLabelText('Your name'), 'Maya');
    await fireEvent.press(button('I promise'));
  };
  test('one page: 2 minutes, only the promise', async () => {
    answers();
    await render(<MinutesScreen />);
    expect(screen.getByRole('header', { name: 'Show up 2 minutes a day' })).toBeOnTheScreen();
    expect(screen.getByText('9/10')).toBeOnTheScreen();
    // Back and the promise: nothing else to tap.
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel ?? '')).toEqual(['Back', 'I promise']);
    expect(screen.queryByText(/4 minutes|3 minutes|words a day/i)).toBeNull();
  });

  test('the promise saves 2 minutes and the profile, then the Kai chat opens', async () => {
    answers();
    await render(<MinutesScreen />);
    await promise();
    expect(mockApi.saveProfile).toHaveBeenCalledWith(expect.objectContaining({ dailyMinutes: 2, goal: 'work', interests: [] }));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai');
  });

  test('a save that fails stays on the page, says so, and the promise can be tapped again', async () => {
    answers();
    mockApi.saveProfile.mockRejectedValueOnce(new Error('down'));
    await render(<MinutesScreen />);
    await promise();
    expect(screen.getByText('Could not save. Try again.')).toBeOnTheScreen();
    expect(mockRouter.push).not.toHaveBeenCalled();
    await fireEvent.press(button('I promise'));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai');
  });
});

describe('the plan box', () => {
  const plan: Plan = { goalWords: 1000, learnedWords: 0, sentence: '', deckCount: 40, wordsPerDay: 10, decks: [] };
  test('shows the daily minimum and no words a day', async () => {
    await render(<PlanBox plan={plan} dailyMinutes={2} onShowPlan={jest.fn()} />);
    expect(screen.getByText('40 DECKS · 1,000 WORDS · AT LEAST 2 MIN A DAY')).toBeOnTheScreen();
    expect(screen.queryByText(/10 A DAY/)).toBeNull();
  });
});

describe('Profile: practice time', () => {
  const maya = { learningLanguage: 'en', nativeLanguage: 'es', learningName: 'English', nativeName: 'Spanish', level: 'intermediate', cefr: 'B1', goal: 'work', goalOther: null, exam: null, wordsPerDay: 15, appLanguage: null, name: 'Maya', occupation: null, targetDate: null, targetNote: null } as ProfileView;
  const row = (name: RegExp) => screen.getByRole('button', { name });
  const shown = async (p: ProfileView) => {
    mockApi.fetchProfile.mockResolvedValue(p);
    mockApi.fetchMemory.mockResolvedValue({ byStage: [0, 0, 0, 0, 0, 0], new: 0, learning: 0, mastered: 0, gapsInDays: [3, 7, 30, 30, 90] });
    mockApi.fetchKaiChat.mockResolvedValue({ translationOn: true } as Awaited<ReturnType<typeof api.fetchKaiChat>>);
    await render(<ProfileScreen />);
    await waitFor(() => expect(screen.getByText('Maya')).toBeOnTheScreen());
  };

  test('a learner from before (15 words a day, no minutes) sees at least 4 minutes and no words a day', async () => {
    await shown(maya);
    expect(row(/^Practice time, At least 4 min$/)).toBeOnTheScreen();
    expect(screen.getByText('AT LEAST 4 MIN A DAY')).toBeOnTheScreen();
    expect(screen.queryByText(/words a day/i)).toBeNull();
  });

  test('change to 2 minutes: saved, shown in the row and the You card, the reminders made again', async () => {
    await shown({ ...maya, dailyMinutes: 4 });
    mockApi.saveDailyMinutes.mockResolvedValue({ ...maya, dailyMinutes: 2 });
    await fireEvent.press(row(/^Practice time, At least 4 min$/));
    expect(button('4 min')).toBeSelected();
    expect(button('3 min')).toBeOnTheScreen();
    await fireEvent.press(button('2 min'));
    expect(mockApi.saveDailyMinutes).toHaveBeenCalledWith(2);
    await waitFor(() => expect(row(/^Practice time, At least 2 min$/)).toBeOnTheScreen());
    expect(screen.getByText('AT LEAST 2 MIN A DAY')).toBeOnTheScreen();
    expect(setReminderMinutes).toHaveBeenLastCalledWith(2);
  });

  test('a save that fails keeps the old value and says so', async () => {
    await shown({ ...maya, dailyMinutes: 3 });
    mockApi.saveDailyMinutes.mockRejectedValue(new Error('down'));
    await fireEvent.press(row(/^Practice time, At least 3 min$/));
    await fireEvent.press(button('2 min'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not save. Try again.'));
    expect(row(/^Practice time, At least 3 min$/)).toBeOnTheScreen();
  });
});

describe('the reminder texts', () => {
  const word = { day: '2026-12-13', cardId: 'c1', word: 'harvest', translation: 'cosecha', kind: 'hard' as const, more: [{ cardId: 'c2', word: 'mild' }, { cardId: 'c3', word: 'rent' }] };

  // Hamid, 2026-12-14: seven texts (was five), modulo 7, and no swap for a day with one word ("know" says "this word").
  test('the seven templates for 4 minutes', () => {
    expect(REMINDER_TEMPLATES).toEqual(['promise', 'meaning', 'waiting', 'know', 'garden', 'just', 'one']);
    expect(REMINDER_TEMPLATES.map((k) => reminderText(k, 4, word))).toEqual([
      { title: 'Your 4-minute promise', body: 'You promised 4 minutes a day. Keep it today?' },
      { title: 'Do you know what “harvest” means?', body: 'Tap to find out.' },
      { title: 'Your 4 minutes are waiting', body: 'Start with “harvest”.' },
      { title: 'Do you know these words?', body: 'harvest · mild · rent' },
      { title: 'Time to water your words 🌱', body: '4 minutes today, and they keep growing.' },
      { title: 'Just 4 minutes today?', body: '“harvest” is waiting for you.' },
      { title: 'Do you remember “harvest”?', body: 'Give it at least 4 minutes today.' },
    ]);
  });

  test('which template a day gets: days since 2026-01-01, modulo 7, in order', () => {
    const a = reminderTemplate('2026-12-13', 3);
    const b = reminderTemplate('2026-12-14', 3);
    expect(REMINDER_TEMPLATES.indexOf(b)).toBe((REMINDER_TEMPLATES.indexOf(a) + 1) % 7);
    expect(reminderTemplate('2026-01-01', 3)).toBe('promise');
    expect(reminderTemplate('2026-01-02', 3)).toBe('meaning');
    expect(reminderTemplate('2026-01-08', 3)).toBe('promise');
  });

  test('a day with one word gets the same turn; two days in a row still differ', () => {
    expect(reminderTemplate('2026-01-04', 1)).toBe('know');
    for (let d = 1; d < 30; d++) {
      const day = (n: number) => `2026-01-${String(n).padStart(2, '0')}`;
      expect(reminderTemplate(day(d), 1)).not.toBe(reminderTemplate(day(d + 1), 1));
    }
  });

  test('the texts are in the app language; the words never are', () => {
    setLanguage('es');
    const { title, body } = reminderText('know', 4, word);
    expect(title).not.toBe('Do you know these words?');
    expect(body).toBe('harvest · mild · rent');
  });
});

test('the profile save in onboarding sets the reminder minutes', async () => {
  answers();
  await render(<MinutesScreen />);
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Maya');
  await act(async () => fireEvent.press(button('I promise')));
  expect(setReminderMinutes).toHaveBeenCalledWith(2);
});
