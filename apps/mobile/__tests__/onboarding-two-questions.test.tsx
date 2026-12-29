import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { setClient } from '@/analytics';
import { useOnboardingTracking } from '@/analytics/watch';
import { createApi } from '@/api/client';
import LanguageAppsScreen from '@/app/onboarding/language-apps';
import WouldPayScreen from '@/app/onboarding/would-pay';
import { afterGoal, profileBody, stepFor, TOTAL_STEPS } from '@/onboarding/flow';
import { getAnswers, resetAnswers, setAnswers } from '@/onboarding/store';

// Two onboarding questions after the goal (Hamid, 2026-12-14; Figma V3 O8b 6160:9816 and O8c 6160:9898): how many
// language apps are on the phone, and would the learner pay. With them PostHog can show who pays, by what they said.
const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => false }));

const go = () => screen.getByRole('button', { name: 'Continue' });
const radios = () => screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel);
let calls: unknown[][] = [];
beforeEach(() => {
  jest.clearAllMocks();
  resetAnswers();
  calls = [];
  setClient({ capture: (event, props) => void calls.push([event, props]), identify: () => {}, reset: () => {} });
});
afterEach(() => setClient(null));

test('the order: goal (or the exam page), language apps, would you pay, the promise; 12 steps in all', () => {
  expect(afterGoal('work')).toBe('/onboarding/language-apps');
  expect(afterGoal('exam')).toBe('/onboarding/exam');
  expect([stepFor('goal'), stepFor('language-apps'), stepFor('would-pay'), stepFor('minutes'), TOTAL_STEPS]).toEqual([8, 9, 10, 11, 12]);
});

test('How many language apps: four answers, one must be picked, then the next question', async () => {
  await render(<LanguageAppsScreen />);
  expect(screen.getByRole('header', { name: 'How many language apps are on your phone?' })).toBeOnTheScreen();
  expect(screen.getByText('9/12')).toBeOnTheScreen();
  expect(radios()).toEqual(['None yet', '1', '2 or 3', '4 or more']);
  expect(go()).toBeDisabled();
  await fireEvent.press(screen.getByRole('radio', { name: '2 or 3' }));
  await fireEvent.press(go());
  expect(getAnswers().languageApps).toBe('two_or_three');
  expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/would-pay');
});

test('Would you pay: four answers, one must be picked, then the AI permission (Hamid, 2026-12-15)', async () => {
  await render(<WouldPayScreen />);
  expect(screen.getByRole('header', { name: 'Would you pay for an app that does only one thing: grow your vocabulary?' })).toBeOnTheScreen();
  expect(screen.getByText('10/12')).toBeOnTheScreen();
  expect(radios()).toEqual(['Yes, if it helps me really use new words', 'Maybe, if the price is fair', 'I already pay for one', 'No, only free apps']);
  expect(go()).toBeDisabled();
  await fireEvent.press(screen.getByRole('radio', { name: 'I already pay for one' }));
  await fireEvent.press(go());
  expect(getAnswers().wouldPay).toBe('already_pays');
  expect(mockRouter.push).toHaveBeenCalledWith('/ai-permission');
});

test('a long answer makes its row taller: never squeezed, never cut', async () => {
  await render(<WouldPayScreen />);
  const row = StyleSheet.flatten(screen.getByTestId('option-yes').props.style);
  expect(row.height).toBeUndefined();
  expect(row).toMatchObject({ minHeight: 56, paddingVertical: 12 });
});

test('Back keeps the answers', async () => {
  setAnswers({ languageApps: 'one', wouldPay: 'no' });
  await render(<LanguageAppsScreen />);
  expect(screen.getByRole('radio', { name: '1' })).toBeChecked();
  await screen.unmount();
  await render(<WouldPayScreen />);
  expect(screen.getByRole('radio', { name: 'No, only free apps' })).toBeChecked();
});

describe('saved and counted', () => {
  const answered = () =>
    setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'fa', name: 'Persian' }, level: 'beginner', goal: 'work', languageApps: 'four_or_more', wouldPay: 'yes' });

  test('both go with the profile; a profile without them sends neither', () => {
    answered();
    expect(profileBody(getAnswers())).toMatchObject({ languageApps: 'four_or_more', wouldPay: 'yes' });
    setAnswers({ languageApps: null, wouldPay: null });
    expect(Object.keys(profileBody(getAnswers()))).not.toEqual(expect.arrayContaining(['languageApps']));
    expect(Object.keys(profileBody(getAnswers()))).not.toEqual(expect.arrayContaining(['wouldPay']));
  });

  test('each answer is one step of the funnel', async () => {
    const Root = () => (useOnboardingTracking(), null);
    await render(<Root />);
    await act(async () => setAnswers({ languageApps: 'none' }));
    await act(async () => setAnswers({ wouldPay: 'maybe' }));
    expect(calls).toEqual([
      ['onboarding_step_done', { step: 'language_apps', value: 'none' }],
      ['onboarding_step_done', { step: 'would_pay', value: 'maybe' }],
    ]);
  });

  test('saving the profile puts both on the event and on the person', async () => {
    answered();
    const body = profileBody(getAnswers());
    const track = jest.fn();
    const person = jest.fn();
    const fetch = async () => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    await createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: fetch as unknown as typeof globalThis.fetch, analytics: { track, person } }).saveProfile(body);
    const facts = { language_apps: 'four_or_more', would_pay: 'yes' };
    expect(track).toHaveBeenCalledWith('profile_saved', expect.objectContaining(facts));
    expect(person).toHaveBeenCalledWith(expect.objectContaining(facts));
  });
});
