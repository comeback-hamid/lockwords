import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Keyboard, StyleSheet } from 'react-native';

import type { KaiOnboardingReply } from '@/api/client';
import KaiScreen from '@/app/onboarding/kai';
import MinutesScreen from '@/app/onboarding/minutes';
import { api } from '@/auth/boot';
import { setLanguage } from '@/i18n';
import en from '@/i18n/en.json';
import { setReminderMinutes } from '@/notifications/sync';
import { getAnswers, resetAnswers, setAnswers } from '@/onboarding/store';
import { colors } from '@/theme/theme';

// The 2-minute promise page (Hamid, 2026-12-14; Figma V3 O9c 6148:3644 empty, O9d 6148:3749 signed). It replaces
// "Just 2 minutes a day?": the learner signs a promise with their name. The signed name is the learner's name, so
// Kai's chat does not ask for it again.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({
  api: { saveProfile: jest.fn(), saveChat: jest.fn(), draftPlan: jest.fn(), kaiReply: jest.fn(), kaiOnboarding: jest.fn(), startPlan: jest.fn(), fetchPlanStatus: jest.fn(), fetchPlan: jest.fn(), fetchKaiScript: jest.fn(), fetchKaiChat: jest.fn(), setKaiTranslation: jest.fn() },
}));
jest.mock('@/review/speech-language', () => ({ saveSpeechLanguage: jest.fn(async () => {}) }));
jest.mock('@/notifications/sync', () => ({ setReminderMinutes: jest.fn(async () => {}) }));
jest.mock('@/onboarding/finished', () => ({ markOnboardingFinished: jest.fn(async () => {}) }));
jest.mock('@/kai-tab/preload', () => ({ forgetPreloadedKai: jest.fn() }));
jest.mock('@/review/first-round', () => ({ startFirstRound: jest.fn(async () => true) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const promise = () => screen.getByRole('button', { name: 'I promise' });
const nameBox = () => screen.getByLabelText('Your name');
const sign = (name: string) => fireEvent.changeText(nameBox(), name);
const kaiSays = (text: string) => screen.getByLabelText(`Kai: ${text}`);
const styleOf = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

beforeEach(() => {
  jest.clearAllMocks();
  resetAnswers();
  setLanguage('en');
  setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'en', name: 'English' }, level: 'intermediate', goal: 'work' });
  mockApi.saveProfile.mockReset().mockImplementation(async (p) => p);
  mockApi.saveChat.mockReset().mockImplementation(async (c) => c);
  mockApi.draftPlan.mockReset().mockResolvedValue(undefined);
});

describe('the promise page, empty', () => {
  test('Kai, the title, the line, the promise card with the learned language, and a button that is off', async () => {
    await render(<MinutesScreen />);
    expect(screen.getByTestId('minutes-picture', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Show up 2 minutes a day' })).toBeOnTheScreen();
    expect(screen.getByText('A small daily habit beats a big plan. At least 2 minutes. More is always welcome.')).toBeOnTheScreen();
    expect(screen.getByText('MY PROMISE')).toBeOnTheScreen();
    expect(screen.getByText('I will practice English for at least 2 minutes every day.')).toBeOnTheScreen();
    expect(nameBox().props.placeholder).toBe('Your name');
    expect(screen.getByText('Type your name to sign')).toBeOnTheScreen();
    expect(screen.queryByText('Signed today')).toBeNull();
    expect(promise()).toBeDisabled();
    expect(screen.getByText('9/10')).toBeOnTheScreen();
    // Back and the promise: nothing else to tap.
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel ?? '')).toEqual(['Back', 'I promise']);
  });

  test('the promise is in the hand font; the card is a sheet with a thin line', async () => {
    await render(<MinutesScreen />);
    expect(styleOf(screen.getByText('I will practice English for at least 2 minutes every day.')).fontFamily).toMatch(/^Caveat/);
    const card = styleOf(screen.getByTestId('promise-card'));
    expect(card).toMatchObject({ backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 16 });
  });

  test('the language is a value in the text: another language, in the app’s language', async () => {
    setAnswers({ learning: { code: 'es', name: 'Spanish' } });
    await render(<MinutesScreen />);
    expect(screen.getByText('I will practice Spanish for at least 2 minutes every day.')).toBeOnTheScreen();
  });

  test('no number claim anywhere on the page or in its texts', async () => {
    await render(<MinutesScreen />);
    expect(screen.queryByText(/57|times more|%/)).toBeNull();
    const texts = Object.entries(en).filter(([key]) => key.startsWith('onboarding.promise.') || key.startsWith('onboarding.minutes.'));
    expect(texts.length).toBeGreaterThan(0);
    for (const [, text] of texts) expect(text).not.toMatch(/57|times more|%/);
  });

  test('a tap on the button with no name does nothing', async () => {
    await render(<MinutesScreen />);
    await fireEvent.press(promise());
    expect(mockApi.saveProfile).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

describe('the promise page, signed', () => {
  test('a typed name shows in the hand font in forest green, the line says "Signed today", the button is on', async () => {
    await render(<MinutesScreen />);
    await sign('Maya');
    expect(nameBox().props.value).toBe('Maya');
    const look = styleOf(nameBox());
    expect(look.fontFamily).toMatch(/^Caveat/);
    expect(look.color).toBe(colors.button);
    expect(screen.getByText('Signed today')).toBeOnTheScreen();
    expect(screen.queryByText('Type your name to sign')).toBeNull();
    expect(promise()).toBeEnabled();
  });

  test('only spaces is not a name', async () => {
    await render(<MinutesScreen />);
    await sign('   ');
    expect(promise()).toBeDisabled();
    expect(screen.getByText('Type your name to sign')).toBeOnTheScreen();
  });

  test('a name erased again turns the button off', async () => {
    await render(<MinutesScreen />);
    await sign('Maya');
    await sign('');
    expect(promise()).toBeDisabled();
  });

  test('a Persian name is written right to left, in the middle of the line, in a font that has its letters', async () => {
    await render(<MinutesScreen />);
    await sign('حمید');
    const look = styleOf(nameBox());
    expect(look.writingDirection).toBe('rtl');
    expect(look.textAlign).toBe('center');
    expect(look.fontFamily).not.toMatch(/^Caveat/);
    await sign('Maya');
    expect(styleOf(nameBox()).writingDirection).toBe('ltr');
  });

  // The scroll itself is `useScrollToEndOnKeyboard` (tested in chat-translate-keyboard.test.tsx): here, the page uses it.
  test('the page listens for the keyboard to scroll to its end; the button is in the footer, outside the scrolling part', async () => {
    const shown: (() => void)[] = [];
    const listen = jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, fn: () => void) => {
      if (event === 'keyboardDidShow') shown.push(fn);
      return { remove: jest.fn() };
    }) as never);
    try {
      await render(<MinutesScreen />);
      expect(shown.length).toBe(1);
      await act(async () => shown[0]!()); // it must not throw
      expect(screen.getByTestId('question-footer')).toContainElement(promise());
      expect(screen.getByTestId('question-scroll')).toContainElement(nameBox());
    } finally {
      listen.mockRestore();
    }
  });

  test('the name is 40 letters at most', async () => {
    await render(<MinutesScreen />);
    expect(nameBox().props.maxLength).toBe(40);
  });

  test('coming back to the page keeps the signed name', async () => {
    setAnswers({ name: 'Maya' });
    await render(<MinutesScreen />);
    expect(nameBox().props.value).toBe('Maya');
    expect(promise()).toBeEnabled();
  });
});

describe('I promise', () => {
  test('saves the profile with 2 minutes, then the name, asks for the draft, sets the reminders, opens Kai', async () => {
    await render(<MinutesScreen />);
    await sign('  Maya ');
    await fireEvent.press(promise());
    expect(mockApi.saveProfile).toHaveBeenCalledWith(expect.objectContaining({ dailyMinutes: 2, goal: 'work' }));
    expect(mockApi.saveChat).toHaveBeenCalledWith({ name: 'Maya' });
    expect(mockApi.saveProfile.mock.invocationCallOrder[0]!).toBeLessThan(mockApi.saveChat.mock.invocationCallOrder[0]!);
    expect(mockApi.draftPlan).toHaveBeenCalledTimes(1);
    expect(setReminderMinutes).toHaveBeenCalledWith(2);
    expect(getAnswers().name).toBe('Maya');
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai');
  });

  test('saving: the button is off and a second tap saves nothing twice', async () => {
    let saved!: () => void;
    mockApi.saveProfile.mockImplementation((p) => new Promise((resolve) => (saved = () => resolve(p))));
    await render(<MinutesScreen />);
    await sign('Maya');
    await fireEvent.press(promise());
    expect(promise()).toBeDisabled();
    await fireEvent.press(promise());
    expect(mockApi.saveProfile).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).not.toHaveBeenCalled();
    saved();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai'));
  });

  test('the profile could not be saved: the page stays, says so, and the promise can be tapped again', async () => {
    mockApi.saveProfile.mockRejectedValueOnce(new Error('down'));
    await render(<MinutesScreen />);
    await sign('Maya');
    await fireEvent.press(promise());
    expect(screen.getByText('Could not save. Try again.')).toBeOnTheScreen();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(mockApi.saveChat).not.toHaveBeenCalled();
    expect(nameBox().props.value).toBe('Maya'); // the name is still signed
    expect(promise()).toBeEnabled();
    await fireEvent.press(promise());
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai');
    expect(screen.queryByText('Could not save. Try again.')).toBeNull();
  });

  test('the name could not be saved: the same, nothing opens', async () => {
    mockApi.saveChat.mockRejectedValueOnce(new Error('down'));
    await render(<MinutesScreen />);
    await sign('Maya');
    await fireEvent.press(promise());
    expect(screen.getByText('Could not save. Try again.')).toBeOnTheScreen();
    expect(mockRouter.push).not.toHaveBeenCalled();
    await fireEvent.press(promise());
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/kai');
  });
});

describe('Kai’s chat after a signed promise', () => {
  const question = (text: string): KaiOnboardingReply => ({ done: false, lines: [{ text }], answers: {} });
  beforeEach(() => {
    mockApi.kaiOnboarding.mockReset().mockResolvedValueOnce(question('You learn English for **work**. What do you do?')).mockResolvedValue({ done: true, lines: [{ text: 'Got it! ✏️' }], answers: { occupation: 'Designer' } });
    mockApi.kaiReply.mockReset().mockImplementation(async (_step, text) => ({ onScript: true, answer: text }));
    mockApi.startPlan.mockReset().mockResolvedValue({ state: 'ready', steps: [] });
    mockApi.fetchPlan.mockReset().mockResolvedValue({ goalWords: 1000, learnedWords: 0, sentence: '', deckCount: 40, wordsPerDay: 10, decks: [] });
    mockApi.setKaiTranslation.mockResolvedValue(undefined);
  });

  test('Kai greets by name and goes straight to its first question: the name is never asked', async () => {
    setAnswers({ name: 'Maya' });
    await render(<KaiScreen />);
    await waitFor(() => expect(kaiSays('You learn English for work. What do you do?')).toBeOnTheScreen());
    expect(kaiSays('Hi! I’m Kai 👋')).toBeOnTheScreen();
    expect(kaiSays('Nice to meet you, Maya! 🌱')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/What’s your name/)).toBeNull();
    expect(mockApi.kaiReply).not.toHaveBeenCalled();
    expect(mockApi.kaiOnboarding).toHaveBeenNthCalledWith(1, []);
  });

  test('the first typed text is the answer to Kai’s question, not a name; the plan is saved with the signed name', async () => {
    setAnswers({ name: 'Maya' });
    await render(<KaiScreen />);
    await waitFor(() => expect(kaiSays('You learn English for work. What do you do?')).toBeOnTheScreen());
    await fireEvent.changeText(screen.getByLabelText('Message'), 'Designer');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(mockApi.startPlan).toHaveBeenCalled());
    expect(mockApi.kaiReply).not.toHaveBeenCalled();
    expect(mockApi.kaiOnboarding).toHaveBeenNthCalledWith(2, [{ from: 'kai', text: 'You learn English for **work**. What do you do?' }, { from: 'user', text: 'Designer' }]);
    expect(mockApi.saveChat).toHaveBeenLastCalledWith({ name: 'Maya', occupation: 'Designer' });
    await waitFor(() => expect(kaiSays('Done, Maya! 🎉 I designed a plan for you.')).toBeOnTheScreen());
  });

  test('no signed name (an old install in the middle of onboarding): Kai asks the name as before', async () => {
    await render(<KaiScreen />);
    await waitFor(() => expect(kaiSays('I’ll help you learn English words. What’s your name?')).toBeOnTheScreen());
    expect(mockApi.kaiOnboarding).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Message'), 'Sara');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(kaiSays('Nice to meet you, Sara! 🌱')).toBeOnTheScreen());
    expect(mockApi.kaiReply).toHaveBeenCalledWith('name', 'Sara', [], 'target');
    expect(mockApi.saveChat).toHaveBeenCalledWith({ name: 'Sara' });
  });
});
