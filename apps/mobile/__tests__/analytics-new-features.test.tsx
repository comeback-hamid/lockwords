import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setClient } from '@/analytics';
import { forgetWordInfoSeen, noteWordInfoSeen } from '@/analytics/seen';
import { useOnboardingTracking, watchEndCards } from '@/analytics/watch';
import MinutesScreen from '@/app/onboarding/minutes';
import { resetAnswers, setAnswers } from '@/onboarding/store';
import { setPhase, setRound, type SessionEnd } from '@/review/round-store';

// The events of the features that came after PostHog (2026-12-14): the promise page, the end cards, the practice more
// page's minutes, My plan, the word info line, and the onboarding steps that had none.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { saveProfile: jest.fn(async () => ({})), saveChat: jest.fn(async () => ({})), draftPlan: jest.fn(async () => {}) } }));
jest.mock('@/notifications/sync', () => ({ setReminderMinutes: jest.fn(async () => {}) }));
jest.mock('@/review/speech-language', () => ({ saveSpeechLanguage: jest.fn(async () => {}) }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

let events: [string, unknown?][] = [];
beforeEach(() => {
  events = [];
  setClient({ capture: (event, props) => void events.push([event, props]), identify: () => {}, reset: () => {} });
});
afterEach(() => setClient(null));

const CARD = { id: 'c1', deckId: 'd1', deckTopic: 'Food', word: 'apple', translation: 'سیب', example: '', exampleTranslation: '', stage: 0, planted: false, canUseIt: false };
const word = (id: string) => ({ id, word: id, before: { stage: 0 }, after: { stage: 1 }, event: null });
const END: SessionEnd = { minutes: 2, extra: false, streakDays: 5, streakFrom: 4, planted: Array.from({ length: 14 }, (_, i) => word(`p${i}`)), watered: [word('w')], card: 0, celebrated: false, stamp: 's1' };

describe('the promise page', () => {
  beforeEach(() => resetAnswers());

  test('shown once; signing it is the onboarding step "promise" (never the name)', async () => {
    function Steps() {
      useOnboardingTracking();
      return null;
    }
    setAnswers({ learning: { code: 'es', name: 'Spanish' }, speaks: { code: 'fa', name: 'Persian' }, level: 'beginner', goal: 'travel' });
    await render(<Steps />);
    events = []; // the earlier steps (their own test is in analytics-watch)
    await render(<MinutesScreen />);
    expect(events).toEqual([['promise_shown', {}]]);
    await fireEvent.changeText(screen.getByTestId('promise-name'), 'Hamid');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'I promise' })));
    expect(events).toEqual([
      ['promise_shown', {}],
      ['onboarding_step_done', { step: 'promise', value: 'signed' }],
    ]);
    expect(JSON.stringify(events)).not.toContain('Hamid');
  });
});

describe('onboarding steps that had no event', () => {
  beforeEach(() => resetAnswers());
  function Steps() {
    useOnboardingTracking();
    return null;
  }

  test('the app language pick and the word test are steps too', async () => {
    await render(<Steps />);
    await act(async () => setAnswers({ appLanguage: 'target' }));
    await act(async () => setAnswers({ estimate: { cefr: 'B1', words: 2500, outOf: 5000, reliable: true, startingFresh: false, fakesTicked: 0 } as never }));
    expect(events).toEqual([
      ['onboarding_step_done', { step: 'app_language', value: 'target' }],
      ['onboarding_step_done', { step: 'word_test', value: 'B1' }],
    ]);
  });
});

describe('end cards', () => {
  test('each card shown and swiped once, with its counts and the "+N more" chip', () => {
    const stop = watchEndCards();
    setRound([CARD]);
    setPhase('end', END);
    setPhase('end', { ...END, celebrated: true }); // the same card: nothing new
    setPhase('end', { ...END, card: 1 });
    setPhase('end', { ...END, card: 2 });
    setPhase('more', null);
    stop();
    expect(events).toEqual([
      ['end_card_shown', { card: 'celebrate', index: 0, of: 3, word_count: 0, more_chip: false, day_one: false, streak_days: 5 }],
      ['end_card_swiped', { card: 'celebrate', index: 0, of: 3 }],
      ['end_card_shown', { card: 'planted', index: 1, of: 3, word_count: 14, more_chip: true, day_one: false, streak_days: 5 }],
      ['end_card_swiped', { card: 'planted', index: 1, of: 3 }],
      ['end_card_shown', { card: 'watered', index: 2, of: 3, word_count: 1, more_chip: false, day_one: false, streak_days: 5 }],
      ['end_card_swiped', { card: 'watered', index: 2, of: 3 }],
    ]);
  });
});

describe('the word info line', () => {
  beforeEach(() => forgetWordInfoSeen());

  test('said once per card, with the number of parts and the level only', () => {
    noteWordInfoSeen('c1', { pos: 'noun', register: 'everyday', level: 'B1' });
    noteWordInfoSeen('c1', { pos: 'noun', register: 'everyday', level: 'B1' });
    noteWordInfoSeen('c2', { pos: 'verb' });
    noteWordInfoSeen('c3', null); // no line: nothing
    expect(events).toEqual([
      ['word_info_seen', { card_id: 'c1', parts: 3, level: 'B1' }],
      ['word_info_seen', { card_id: 'c2', parts: 1, level: null }],
    ]);
  });
});
