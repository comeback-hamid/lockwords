import { analyticsOn, clean, identify, reset, setClient, setPerson, track, withoutIds, type Client } from '@/analytics';

// The analytics module (openspec b18-posthog): one place that sends events. Off unless a client is given.
type Call = [string, ...unknown[]];
function fake(): { client: Client; calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    client: {
      capture: (event, props) => void calls.push(['capture', event, props]),
      identify: (id, props) => void calls.push(['identify', id, props]),
      reset: () => void calls.push(['reset']),
    },
  };
}
afterEach(() => setClient(null));

test('with no client (Jest, a dev build) nothing is sent and nothing throws', () => {
  expect(() => {
    track('app_opened');
    track('card_swiped', { card_id: 'c1', direction: 'got_it', stage: 1, again: false, replaced: false });
    identify('u1');
    setPerson({ level: 'beginner' });
    reset();
  }).not.toThrow();
});

test('an event goes to the client with its properties', () => {
  const { client, calls } = fake();
  setClient(client);
  track('card_swiped', { card_id: 'c1', direction: 'too_easy', stage: 5, kind: 'review', again: false, replaced: true });
  expect(calls).toEqual([['capture', 'card_swiped', { card_id: 'c1', direction: 'too_easy', stage: 5, kind: 'review', again: false, replaced: true }]]);
});

test('a client that throws never breaks the app', () => {
  const boom = () => {
    throw new Error('no network');
  };
  setClient({ capture: boom, identify: boom, reset: boom });
  expect(() => {
    track('app_opened');
    identify('u1');
    setPerson({ level: 'beginner' });
    reset();
  }).not.toThrow();
});

test('what a learner typed, names, sentences, Kai’s lines and tokens never leave the phone', () => {
  const dirty = { card_id: 'c1', text: 'my secret', name: 'Hamid', sentence: 'I eat', message: 'hi', word: 'apple', topic: 'my job', token: 'abc', access_token: 'abc', email: 'a@b.c', lines: 'x', goal_other: 'x', nested: { text: 'x' }, list: ['a'], stage: 2, ok: true, nothing: null };
  expect(clean(dirty)).toEqual({ card_id: 'c1', stage: 2, ok: true, nothing: null });
  const { client, calls } = fake();
  setClient(client);
  (track as (event: string, props: unknown) => void)('kai_message_sent', dirty);
  expect(calls[0]![2]).toEqual({ card_id: 'c1', stage: 2, ok: true, nothing: null });
});

test('a long text is cut short', () => {
  expect((clean({ error_message: 'x'.repeat(1000) }).error_message as string).length).toBe(300);
});

test('ids are taken out of a route', () => {
  expect(withoutIds('/deck/0b9f3c1e-8a55-4c0e-9d0a-3f1f0d1c2b3a')).toBe('/deck/:id');
  expect(withoutIds('/use-it/42?from=round')).toBe('/use-it/:id');
  expect(withoutIds('/v1/kai/notice/n_8f2c9a7b6d5e4f3a/reply')).toBe('/v1/kai/notice/:id/reply');
  expect(withoutIds('/v1/cards/{id}/swipe')).toBe('/v1/cards/:id/swipe');
  expect(withoutIds('/onboarding/words-a-day')).toBe('/onboarding/words-a-day');
  expect(withoutIds('/')).toBe('/');
});

test('identify is sent once per learner, with the person properties known so far', () => {
  const { client, calls } = fake();
  setClient(client);
  setPerson({ level: 'beginner', learning_language: 'es' });
  identify('u1');
  identify('u1');
  expect(calls).toEqual([['identify', 'u1', { level: 'beginner', learning_language: 'es' }]]);
});

test('a person property that changes later is sent for the signed-in learner', () => {
  const { client, calls } = fake();
  setClient(client);
  identify('u1');
  setPerson({ app_language: 'fa' });
  setPerson({ app_language: 'fa' }); // nothing new: not sent again
  expect(calls.slice(1)).toEqual([['capture', '$set', { $set: { app_language: 'fa' } }]]);
});

test('reset forgets the learner: the next one is identified again, without the old properties', () => {
  const { client, calls } = fake();
  setClient(client);
  setPerson({ level: 'advanced' });
  identify('u1');
  reset();
  identify('u2');
  expect(calls.slice(1)).toEqual([['reset'], ['identify', 'u2', {}]]);
});

test('in Jest the real client is never started', () => {
  const { PostHog } = jest.requireMock('posthog-react-native') as { PostHog: jest.Mock };
  (jest.requireActual('@/analytics/start') as typeof import('@/analytics/start')).startAnalytics();
  expect(PostHog).not.toHaveBeenCalled();
  expect(() => track('app_opened')).not.toThrow();
});

test('on in a release build that talks to the cloud; off in Jest, in dev and on a local server unless the flag says on', () => {
  expect(analyticsOn({ dev: false, jest: false, cloud: true })).toBe(true);
  expect(analyticsOn({ dev: true, jest: false, cloud: true })).toBe(false);
  expect(analyticsOn({ dev: false, jest: false, cloud: false })).toBe(false);
  expect(analyticsOn({ dev: true, jest: false, cloud: false, flag: 'on' })).toBe(true);
  expect(analyticsOn({ dev: false, jest: false, cloud: true, flag: 'off' })).toBe(false);
  expect(analyticsOn({ dev: false, jest: true, cloud: true, flag: 'on' })).toBe(false);
});
