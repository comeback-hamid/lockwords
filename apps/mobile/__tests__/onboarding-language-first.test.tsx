import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import AppLanguageScreen from '@/app/onboarding/app-language';
import CardsScreen from '@/app/onboarding/cards';
import IntroScreen from '@/app/onboarding/intro';
import LearningScreen from '@/app/onboarding/learning';
import LevelScreen from '@/app/onboarding/level';
import SpeaksScreen from '@/app/onboarding/speaks';
import { getLanguage, setLanguage, useT } from '@/i18n';
import { useOnboardingLanguage } from '@/i18n/app-language';
import { afterLevelPage, asksAppLanguage, profileBody, suggestedAppLanguage, translationStartsOn } from '@/onboarding/flow';
import { getAnswers, resetAnswers, setAnswers } from '@/onboarding/store';
import { phoneSignals } from '@/platform/phone-signals';

// b20-language-guess (Hamid, 2026-12-12): Welcome → learn → mother tongue → intro cards → level → "Keep going in
// Persian?" → the rest. The app stays in the learner's own language until that page.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { checkLanguage: jest.fn(), saveProfile: jest.fn(), fetchKaiScript: jest.fn(async () => ({ native: {}, learning: {} })) } }));
jest.mock('@/onboarding/warm-script', () => ({ warmKaiScript: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/platform/phone-signals', () => ({ phoneSignals: jest.fn(() => ({ preferred: [], region: null, timeZone: null })) }));
const mockSignals = jest.mocked(phoneSignals);

const english = { code: 'en', name: 'English' };
const persian = { code: 'fa', name: 'Persian' };
const spanish = { code: 'es', name: 'Spanish' };
const button = (name: string) => screen.getByRole('button', { name });
const all = { includeHiddenElements: true };

beforeEach(async () => {
  jest.clearAllMocks();
  resetAnswers();
  await act(async () => setLanguage('en'));
});

describe('the order', () => {
  test('Let’s start on the welcome screen opens "What do you want to learn?", not the intro cards', async () => {
    await render(<IntroScreen />);
    await fireEvent.press(button('Let’s start'));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/learning');
    expect(screen.queryByTestId('intro-cards')).toBeNull();
  });

  test('the mother tongue page has Hamid’s title and opens the intro cards', async () => {
    setAnswers({ learning: english });
    await render(<SpeaksScreen />);
    expect(screen.getByRole('header', { name: 'What is your mother tongue?' })).toBeOnTheScreen();
    expect(screen.getByText('2/12')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Persian' }));
    await fireEvent.press(button('Continue'));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/cards');
  });

  test('the intro cards come with no welcome screen, and the last button opens the level page', async () => {
    await render(<CardsScreen />);
    expect(screen.queryByRole('header', { name: 'Hello, I’m Kai' })).toBeNull();
    expect(screen.getByLabelText('Page 1 of 4')).toBeOnTheScreen();
    for (let i = 0; i < 3; i++) await fireEvent.press(button('Next'));
    await fireEvent.press(button('Get started'));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/level');
  });

  test('the intro cards speak the learner’s language and show a word of the language they learn', async () => {
    setAnswers({ learning: spanish, speaks: persian });
    await act(async () => setLanguage('fa'));
    await render(<CardsScreen />);
    expect(screen.queryByText('Your words,\non your lock screen.', all)).toBeNull();
    expect(screen.getByText('la cuenta', all)).toBeTruthy();
    expect(screen.getByText('صورت‌حساب', all)).toBeTruthy();
  });

  test('"What do you want to learn?" keeps its back arrow to the welcome screen', async () => {
    await render(<LearningScreen />);
    expect(screen.getByText('1/12')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'English' }));
    await fireEvent.press(button('Continue'));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/speaks');
  });
});

describe('the mother tongue page starts with the guess', () => {
  test('an English phone in Iran: Persian is picked', async () => {
    mockSignals.mockReturnValue({ preferred: ['en-US'], region: 'IR', timeZone: 'Asia/Tehran' });
    setAnswers({ learning: english });
    await render(<SpeaksScreen />);
    expect(screen.getByRole('radio', { name: 'Persian' }).props.accessibilityState.checked).toBe(true);
  });
});

describe('keep going in your language, or switch', () => {
  test('the page shows only when both languages have app texts', () => {
    expect(asksAppLanguage({ ...getAnswers(), learning: english, speaks: persian })).toBe(true);
    expect(asksAppLanguage({ ...getAnswers(), learning: english, speaks: { code: null, name: 'Swahili' } })).toBe(false);
    expect(asksAppLanguage({ ...getAnswers(), learning: { code: null, name: 'Swahili' }, speaks: persian })).toBe(false);
    expect(afterLevelPage({ ...getAnswers(), learning: english, speaks: persian, level: 'beginner' })).toBe('/onboarding/app-language');
    expect(afterLevelPage({ ...getAnswers(), learning: english, speaks: { code: null, name: 'Swahili' }, level: 'beginner' })).toBe('/onboarding/word-test?page=A');
    expect(afterLevelPage({ ...getAnswers(), learning: english, speaks: { code: null, name: 'Swahili' }, level: 'brand_new' })).toBe('/onboarding/goal');
  });

  test('the level page goes to the new page, and has no note line any more', async () => {
    setAnswers({ learning: english, speaks: persian });
    await render(<LevelScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Intermediate' }));
    expect(screen.queryByText(/From the next page on/)).toBeNull();
    await fireEvent.press(button('Continue'));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/app-language');
  });

  test('the level picks the start: own language for Brand new and Beginner, the learned one for the rest', () => {
    expect(suggestedAppLanguage('brand_new')).toBe('native');
    expect(suggestedAppLanguage('beginner')).toBe('native');
    for (const level of ['some_basics', 'intermediate', 'advanced'] as const) expect(suggestedAppLanguage(level)).toBe('target');
  });

  test('in English it names both languages', async () => {
    setAnswers({ learning: spanish, speaks: english, level: 'beginner' });
    await render(<AppLanguageScreen />);
    expect(screen.getByRole('header', { name: 'Keep going in English?' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Keep going in English' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('radio', { name: 'Switch to Spanish' }).props.accessibilityState.checked).toBe(false);
    expect(screen.queryByText(/target/i)).toBeNull();
  });

  test('in Persian it says Hamid’s own lines', async () => {
    setAnswers({ learning: english, speaks: persian, level: 'beginner' });
    await act(async () => setLanguage('fa'));
    await render(<AppLanguageScreen />);
    expect(screen.getByRole('header', { name: 'میخوای به فارسی ادامه بدیم؟' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'به فارسی ادامه بدیم' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('radio', { name: 'سوییچ کنیم به انگلیسی' })).toBeOnTheScreen();
  });

  test('an Intermediate learner starts with the switch picked; Continue keeps the choice and goes on', async () => {
    setAnswers({ learning: english, speaks: persian, level: 'intermediate' });
    await act(async () => setLanguage('fa'));
    await render(<AppLanguageScreen />);
    expect(screen.getByRole('radio', { name: 'سوییچ کنیم به انگلیسی' }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByTestId('question-continue'));
    expect(getAnswers().appLanguage).toBe('target');
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/word-test?page=A');
  });

  test('Brand new goes on to the goal; coming back keeps the last choice', async () => {
    setAnswers({ learning: spanish, speaks: english, level: 'brand_new', appLanguage: 'target' });
    await render(<AppLanguageScreen />);
    expect(screen.getByRole('radio', { name: 'Switch to Spanish' }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole('radio', { name: 'Keep going in English' }));
    await fireEvent.press(button('Continue'));
    expect(getAnswers().appLanguage).toBe('native');
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/goal');
  });

  test('a new level asks again: the old choice is dropped', async () => {
    setAnswers({ learning: english, speaks: persian, level: 'beginner', appLanguage: 'native' });
    await render(<LevelScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Advanced' }));
    await fireEvent.press(button('Continue'));
    expect(getAnswers().appLanguage).toBeNull();
  });

  test('the choice is saved as the profile’s App language; skipped = empty', () => {
    const answers = { ...getAnswers(), learning: english, speaks: persian, level: 'advanced' as const, goal: 'travel' as const };
    expect(profileBody({ ...answers, appLanguage: 'native' }).appLanguage).toBe('native');
    expect(profileBody({ ...answers, appLanguage: 'target' }).appLanguage).toBe('target');
    expect(profileBody({ ...answers, appLanguage: null }).appLanguage).toBeNull();
  });

  test('the Kai chat’s translation switch follows the choice, else the level', () => {
    expect(translationStartsOn({ level: 'beginner', appLanguage: 'target' })).toBe(false);
    expect(translationStartsOn({ level: 'advanced', appLanguage: 'native' })).toBe(true);
    expect(translationStartsOn({ level: 'beginner', appLanguage: null })).toBe(true);
    expect(translationStartsOn({ level: 'advanced', appLanguage: null })).toBe(false);
    // A2 (Hamid, 2026-12-14): on by default, also with the learned language kept for the app text (A2's suggested pick).
    expect(translationStartsOn({ level: 'some_basics', appLanguage: 'target' })).toBe(true);
    expect(translationStartsOn({ level: 'intermediate', appLanguage: 'target' })).toBe(false);
  });
});

describe('the app language during onboarding', () => {
  function Page() {
    useOnboardingLanguage();
    return <Text>{useT()('common.continue')}</Text>;
  }

  test('stays in the own language after the level until the choice, then follows the choice', async () => {
    await render(<Page />);
    await act(async () => setAnswers({ learning: english, speaks: spanish }));
    expect(screen.getByText('Continuar')).toBeOnTheScreen();
    await act(async () => setAnswers({ level: 'advanced' }));
    expect(screen.getByText('Continuar')).toBeOnTheScreen(); // no choice yet: still Spanish
    await act(async () => setAnswers({ appLanguage: 'target' }));
    expect(getLanguage()).toBe('en');
    await act(async () => setAnswers({ appLanguage: 'native' }));
    expect(getLanguage()).toBe('es');
  });

  test('with no page (own language has no texts) the level rule holds as before', async () => {
    await render(<Page />);
    await act(async () => setAnswers({ learning: spanish, speaks: { code: null, name: 'Swahili' }, level: 'advanced' }));
    expect(getLanguage()).toBe('es');
  });
});
