import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { setClient } from '@/analytics';
import { watchAppState, watchErrors } from '@/analytics/watch';
import AppLanguageScreen from '@/app/onboarding/app-language';
import CardsScreen from '@/app/onboarding/cards';
import IntroScreen from '@/app/onboarding/intro';
import { api } from '@/auth/boot';
import { setLanguage } from '@/i18n';
import { loadAppLanguage } from '@/i18n/app-language';
import { resetAnswers, setAnswers } from '@/onboarding/store';
import { phoneSignals } from '@/platform/phone-signals';
import { startFirstRound } from '@/review/first-round';

// More phone-side moments (openspec b18-posthog): the intro cards, the first round, the app coming to the front, and
// the handler for JS errors nobody caught.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { fetchRoundItems: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => false), markIntroDone: jest.fn(async () => {}) }));
const mockStore = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockStore.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockStore.delete(key)),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

let events: [string, unknown?][] = [];
beforeEach(() => {
  events = [];
  setClient({ capture: (event, props) => void events.push([event, props]), identify: () => {}, reset: () => {} });
});
afterEach(() => setClient(null));

test('the welcome screen and each intro card are said as they come', async () => {
  await render(<IntroScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Let’s start' })); // b20: opens the first language page
  await render(<CardsScreen />); // b20: the intro cards come after the language pages
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(events).toEqual([
    ['onboarding_intro_card', { card: 0 }],
    ['onboarding_intro_card', { card: 1 }],
    ['onboarding_intro_card', { card: 2 }],
  ]);
});

test('the very first round opens', async () => {
  const card = { id: 'c1', deckId: 'd1', deckTopic: 'Food', word: 'apple', translation: 'سیب', example: '', exampleTranslation: '', stage: 0, canUseIt: false };
  jest.mocked(api).fetchRoundItems.mockResolvedValue({ items: [{ kind: 'card', card }, { kind: 'card', card: { ...card, id: 'c2' } }], canLearnMore: false, canContinue: true, cards: [] } as never);
  expect(await startFirstRound()).toBe(true);
  expect(events).toEqual([['first_round_started', { items: 2 }]]);
});

test('the app leaves the front and comes back', () => {
  let heard: (state: AppStateStatus) => void = () => {};
  const remove = jest.fn();
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_name, listener) => {
    heard = listener as (state: AppStateStatus) => void;
    return { remove } as never;
  });
  const stop = watchAppState();
  heard('inactive');
  heard('background');
  heard('active');
  heard('active'); // said once
  expect(events).toEqual([['app_backgrounded', {}], ['app_foregrounded', {}]]);
  stop();
  expect(remove).toHaveBeenCalled();
  spy.mockRestore();
});

test('a JS error nobody caught is one app_error, and the old handler still runs', () => {
  type Handler = (error: unknown, isFatal?: boolean) => void;
  const world = globalThis as { ErrorUtils?: { getGlobalHandler(): Handler; setGlobalHandler(h: Handler): void } };
  const kept = world.ErrorUtils;
  const old = jest.fn();
  let handler: Handler = old;
  world.ErrorUtils = { getGlobalHandler: () => handler, setGlobalHandler: (h) => void (handler = h) };
  const flush = jest.fn();
  watchErrors(flush);
  const error = new Error('boom');
  error.stack = 'Error: boom\n    at f (index.js:1:1)';
  handler(error, true);
  expect(events).toEqual([['app_error', { error_message: 'boom', stack: 'at f (index.js:1:1)', fatal: true }]]);
  expect(old).toHaveBeenCalledWith(error, true);
  expect(flush).toHaveBeenCalled();
  world.ErrorUtils = kept;
});

// b20-language-guess: the first-start guess, and the pick on "Keep going in …?".
describe('b20 language moments', () => {
  test('a fresh install says its guess once; a kept language says nothing', async () => {
    jest.mocked(phoneSignals).mockReturnValue({ preferred: ['en-US'], region: 'IR', timeZone: 'Asia/Tehran' });
    await loadAppLanguage();
    expect(events).toEqual([['onboarding_language_guess', { guess: 'fa', from: 'region_and_time' }]]);
    events = [];
    mockStore.set('lockwords.appLanguage', 'fa');
    await loadAppLanguage();
    expect(events).toEqual([]);
    mockStore.clear();
    setLanguage('en');
  });

  test('Continue on "Keep going in …?" says the pick and what the level suggested', async () => {
    setAnswers({ learning: { code: 'es', name: 'Spanish' }, speaks: { code: 'en', name: 'English' }, level: 'beginner' });
    await render(<AppLanguageScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Switch to Spanish' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(events).toEqual([['onboarding_app_language_pick', { pick: 'target', suggested: 'native' }]]);
    resetAnswers();
  });
});
