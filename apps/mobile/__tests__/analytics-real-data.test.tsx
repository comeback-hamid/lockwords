import { render } from '@testing-library/react-native';

import { identify, reset, setClient, setPerson, type Track } from '@/analytics';
import { forgetCopies, trackOneCopy } from '@/analytics/seen';
import { loadTeamPhone, setTeamPhone, teamFromUrl, TEAM_KEY } from '@/analytics/team';
import TabsLayout from '@/app/(tabs)/_layout';
import { createApi } from '@/api/client';
import { SECURE_KEYS } from '@/auth/session-storage';

// What the real PostHog data showed on 2026-12-15 (docs/events.md, "Checked against the real data").
const mockApi = { fetchKaiChat: jest.fn(async () => ({})), fetchKaiOpener: jest.fn(async () => ({})), fetchPlan: jest.fn(async () => null), fetchKaiNotice: jest.fn(async () => null), fetchKaiDot: jest.fn(async () => null), fetchKaiTabScript: jest.fn(async () => ({})) };
jest.mock('@/auth/boot', () => ({ get api() { return mockApi; } }));
let mockFinished: boolean | null = false;
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => mockFinished }));
jest.mock('@/review/dot', () => ({ useReviewDot: () => false, clearReviewDot: jest.fn() }));
jest.mock('expo-router', () => ({ usePathname: () => '/review', Redirect: () => null }));
jest.mock('expo-router/native-tabs', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const part = () => (props: Record<string, unknown>) => <View {...props} />;
  return { NativeTabs: Object.assign(part(), { Trigger: Object.assign(part(), { Label: () => null, Icon: () => null }) }) };
});
const mockKept = new Map<string, string>();
jest.mock('@/platform/key-store', () => ({ getItemAsync: async (k: string) => mockKept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void mockKept.set(k, v), deleteItemAsync: async (k: string) => void mockKept.delete(k) }));

let calls: unknown[][] = [];
beforeEach(() => {
  jest.clearAllMocks();
  mockKept.clear();
  forgetCopies();
  calls = [];
  setClient({ capture: (event, props) => void calls.push([event, props]), identify: (id, props) => void calls.push(['identify', id, props]), reset: () => void calls.push(['reset']) });
});
afterEach(() => setClient(null));

describe('the four 401s of every fresh install', () => {
  test('the tabs ask the server nothing before onboarding is finished (no guest is signed in yet)', async () => {
    mockFinished = false;
    await render(<TabsLayout />);
    for (const call of Object.values(mockApi)) expect(call).not.toHaveBeenCalled();
  });

  test('after onboarding they read ahead as before', async () => {
    mockFinished = true;
    await render(<TabsLayout />);
    expect(mockApi.fetchKaiNotice).toHaveBeenCalled();
    expect(mockApi.fetchKaiDot).toHaveBeenCalled();
    expect(mockApi.fetchPlan).toHaveBeenCalled();
    expect(mockApi.fetchKaiChat).toHaveBeenCalled();
  });

  test('a 401 for a call that had no login is not a server error; with a login it is', async () => {
    const seen: unknown[] = [];
    const make = (token: string | null) =>
      createApi({ baseUrl: 'http://api.test', getToken: async () => token, fetch: (async () => new Response('{}', { status: 401, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch, analytics: { track: ((e: string, p: unknown) => void seen.push([e, p])) as Track, person: () => {} } });
    await expect(make(null).fetchSummary()).rejects.toThrow();
    expect(seen).toEqual([]);
    await expect(make('tok').fetchSummary()).rejects.toThrow();
    expect(seen).toEqual([['server_error', { status: 401, route: '/v1/review/summary', method: 'GET' }]]);
  });
});

test('after Delete account the next person still has the phone’s facts (platform, version), not the learner’s', () => {
  setPerson({ platform: 'ios', app_version: '1.0.0', app_build: '28', app_language: 'fa', update_id: 'u', level: 'beginner', goal: 'travel' });
  identify('u1');
  reset();
  identify('u2');
  expect(calls.at(-1)).toEqual(['identify', 'u2', { platform: 'ios', app_version: '1.0.0', app_build: '28', app_language: 'fa', update_id: 'u' }]);
});

test('two copies of the tabs say the same thing in the same moment: counted once; a page shown again a moment later counts again', () => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
  trackOneCopy('practice_more_shown');
  trackOneCopy('practice_more_shown');
  trackOneCopy('kai_dot_shown', { why: 'note' });
  trackOneCopy('kai_dot_shown', { why: 'note' });
  now.mockReturnValue(1_000_100);
  trackOneCopy('practice_more_shown');
  now.mockRestore();
  expect(calls.map(([e]) => e)).toEqual(['practice_more_shown', 'kai_dot_shown', 'practice_more_shown']);
});

describe('a phone of our team', () => {
  test('the link turns it on and off; any other link says nothing', () => {
    expect(teamFromUrl('lockwords://review?team=on')).toBe(true);
    expect(teamFromUrl('lockwords://review?team=off')).toBe(false);
    for (const url of ['lockwords://review?first=abc', 'lockwords://review', 'https://evil.example/?team=on', null]) expect(teamFromUrl(url)).toBeNull();
  });

  test('it is kept on the phone, also over Delete account, and marks every person on it', async () => {
    await setTeamPhone(true);
    identify('u1');
    expect(calls).toEqual([['identify', 'u1', { $internal_or_test_user: true }]]);
    reset();
    identify('u2');
    expect(calls.at(-1)).toEqual(['identify', 'u2', { $internal_or_test_user: true }]);
    expect(SECURE_KEYS as readonly string[]).not.toContain(TEAM_KEY);
  });

  test('read again at the next start; a phone that was never marked sends nothing', async () => {
    await loadTeamPhone(true);
    identify('u0');
    expect(calls).toEqual([['identify', 'u0', {}]]);
    mockKept.set(TEAM_KEY, '1');
    await loadTeamPhone(true);
    expect(calls.at(-1)).toEqual(['$set', { $set: { $internal_or_test_user: true } }]);
  });

  test('a simulator or an emulator is always one of ours', async () => {
    await loadTeamPhone(false);
    identify('u1');
    expect(calls).toEqual([['identify', 'u1', { $internal_or_test_user: true }]]);
  });
});
