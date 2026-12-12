import { act, render } from '@testing-library/react-native';

import { setClient } from '@/analytics';
import { errorProps, useOnboardingTracking, useScreenTracking, watchRound, withRoundFacts } from '@/analytics/watch';
import { setFeelOn } from '@/feel/setting';
import { forgetOnboardingFinished, markOnboardingFinished } from '@/onboarding/finished';
import { resetAnswers, setAnswers } from '@/onboarding/store';
import { markIntroDone } from '@/review/intro';
import { setPhase, setRound, type SessionEnd } from '@/review/round-store';

// The phone-side moments that make no server call (openspec b18-posthog): screens, onboarding steps, the end of a
// round, the first round, the sounds switch, JS errors.
let mockPath = '/';
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k) };
});

let events: [string, unknown?][] = [];
beforeEach(() => {
  events = [];
  setClient({ capture: (event, props) => void events.push([event, props]), identify: () => {}, reset: () => {} });
});
afterEach(() => setClient(null));

const CARD = { id: 'c1', deckId: 'd1', deckTopic: 'Food', word: 'apple', translation: 'سیب', example: '', exampleTranslation: '', stage: 0, planted: false, canUseIt: false };
const CHECK = { id: 'k1', cardId: 'c1', type: 'spell' as const, prompt: '', options: [], answer: 0, optionsIn: 'target' as const };
// b20 (2B): the end cards of a session replaced the round card.
const word = (id: string) => ({ id, word: id, before: { stage: 0 }, after: { stage: 1 }, event: null });
const END: SessionEnd = { minutes: 4, extra: false, streakDays: 4, streakFrom: 3, planted: [word('a'), word('b')], watered: [word('c')], card: 0, celebrated: false, stamp: '1' };

describe('screens', () => {
  function Screens() {
    useScreenTracking();
    return null;
  }

  test('each new route is one screen event, with its ids taken out', async () => {
    mockPath = '/onboarding/intro';
    const view = await render(<Screens />);
    mockPath = '/deck/0b9f3c1e-8a55-4c0e-9d0a-3f1f0d1c2b3a';
    await view.rerender(<Screens />);
    await view.rerender(<Screens />); // drawn again on the same route: not a new screen
    mockPath = '/deck/11111111-2222-4333-8444-555555555555'; // another deck: the same screen name, a new visit
    await view.rerender(<Screens />);
    expect(events).toEqual([
      ['screen', { route: '/onboarding/intro' }],
      ['screen', { route: '/deck/:id' }],
      ['screen', { route: '/deck/:id' }],
    ]);
  });
});

describe('onboarding', () => {
  function Onboarding() {
    useOnboardingTracking();
    return null;
  }
  beforeEach(() => {
    resetAnswers();
    forgetOnboardingFinished();
  });

  test('each answer is one step; a typed language is sent as "other", never the text', async () => {
    await render(<Onboarding />);
    await act(async () => setAnswers({ learning: { code: 'es', name: 'Spanish' } }));
    await act(async () => setAnswers({ speaks: { code: null, name: 'my own dialect' } }));
    await act(async () => setAnswers({ level: 'beginner' }));
    await act(async () => setAnswers({ goal: 'exam', goalOther: 'secret' }));
    await act(async () => setAnswers({ exam: 'ielts' }));
    await act(async () => setAnswers({ dailyMinutes: 3 })); // sent with the profile (`profile_saved`), not here
    expect(events).toEqual([
      ['onboarding_step_done', { step: 'learning', value: 'es' }],
      ['onboarding_step_done', { step: 'speaks', value: 'other' }],
      ['onboarding_step_done', { step: 'level', value: 'beginner' }],
      ['onboarding_step_done', { step: 'goal', value: 'exam' }],
      ['onboarding_step_done', { step: 'exam', value: 'ielts' }],
    ]);
  });

  test('onboarding finished is said once, when it happens', async () => {
    await render(<Onboarding />);
    await act(async () => markOnboardingFinished());
    expect(events).toEqual([['onboarding_finished', {}]]);
  });
});

describe('rounds', () => {
  // b20: practice_goal_reached replaced round_finished (Tests replaced: "the round card coming up is the end of a round").
  test('the end cards coming up: the goal was reached, with the session’s numbers', () => {
    const stop = watchRound();
    setRound([CARD]);
    setPhase('end', END);
    setPhase('end', { ...END, celebrated: true }); // the confetti ran: the same end
    setPhase('end', { ...END, card: 1 }); // the next end card: the same end
    stop();
    expect(events).toEqual([['practice_goal_reached', { minutes: 4, extra: false, planted: 2, watered: 1, streak_days: 4 }]]);
  });

  test('a session kept on the phone that opens on its end cards again is not a second goal', () => {
    const stop = watchRound();
    setRound([CARD], 'today', 1, { phase: 'end', end: END });
    stop();
    expect(events).toEqual([]);
  });

  test('a swipe and a practice answer get the facts of the round on screen (new or review, the practice type)', () => {
    setRound([{ kind: 'card', card: CARD }, { kind: 'check', check: CHECK, card: CARD }]);
    withRoundFacts('card_swiped', { card_id: 'c1', direction: 'got_it', stage: 0, again: false, replaced: false });
    withRoundFacts('card_swiped', { card_id: 'gone', direction: 'hard', stage: 2, again: true, replaced: false }); // not in the round on screen: sent as it is
    withRoundFacts('check_answered', { check_id: 'k1', result: 'right', stage: 3, typed: true });
    withRoundFacts('kai_tab_opened');
    expect(events).toEqual([
      ['card_swiped', { card_id: 'c1', direction: 'got_it', stage: 0, stage_before: 0, kind: 'new', again: false, replaced: false }],
      ['card_swiped', { card_id: 'gone', direction: 'hard', stage: 2, again: true, replaced: false }],
      ['check_answered', { check_id: 'k1', result: 'right', stage: 3, typed: true, type: 'spell', card_id: 'c1' }],
      ['kai_tab_opened', {}],
    ]);
  });
});

test('the first round is finished once', async () => {
  await markIntroDone();
  await markIntroDone();
  expect(events).toEqual([['first_round_finished', {}]]);
});

test('the sounds switch', () => {
  setFeelOn(false);
  expect(events).toEqual([['sounds_set', { on: false }]]);
  setFeelOn(true);
});

test('a JS error: the message and the top of the stack only', () => {
  const error = new Error('Cannot read property x of undefined');
  error.stack = ['Error: Cannot read property x of undefined', '    at a (index.js:1:1)', '    at b (index.js:2:2)', '    at c (index.js:3:3)', '    at d (index.js:4:4)'].join('\n');
  expect(errorProps(error, true)).toEqual({ error_message: 'Cannot read property x of undefined', stack: 'at a (index.js:1:1)\nat b (index.js:2:2)\nat c (index.js:3:3)', fatal: true });
  expect(errorProps('plain text', false)).toEqual({ error_message: 'plain text', stack: '', fatal: false });
});
