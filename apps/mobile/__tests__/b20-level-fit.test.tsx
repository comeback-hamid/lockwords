import { render, screen } from '@testing-library/react-native';

import type { Estimate } from '@/api/client';
import { createApi } from '@/api/client';
import EstimateScreen from '@/app/onboarding/estimate';
import { api } from '@/auth/boot';
import { PlanChangeCard } from '@/new-words/plan-change-card';
import { resetAnswers, setAnswers } from '@/onboarding/store';
import { levelName } from '@/profile/texts';

// b20-level-fit, group 3 (openspec/changes/b20-level-fit, specs onboarding/mobile and kai/mobile): the estimate page
// says where the plan starts, Profile shows the plan level, the app asks for Kai's messages with flow 3, the event says
// which message it was, and the "What changed" card counts easier decks and says the other decks already fit.
// The Kai tab parts (the first-round talk, "Change my plan") are in kai-tab-b20.test.tsx.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { fetchEstimate: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const result = (over: Partial<Estimate> = {}): Estimate => ({ words: 1800, outOf: 5000, plus: false, cefr: 'A2', startingFresh: false, reliable: true, fakesTicked: 0, ...over });
const PLAN_LINE = 'Your plan starts at B1, between the level you picked and this test.';

describe('O7: the estimate says where the plan starts', () => {
  beforeEach(() => {
    resetAnswers();
    setAnswers({ learning: { code: 'es', name: 'Spanish' }, level: 'advanced', known: { A: ['hola'], B: [] } });
  });

  test('the pick goes with the estimate request', async () => {
    jest.mocked(api.fetchEstimate).mockResolvedValue(result());
    await render(<EstimateScreen />);
    await screen.findByText('About level A2');
    expect(api.fetchEstimate).toHaveBeenCalledWith('es', { A: ['hola'], B: [] }, 'advanced');
  });

  test('plan level differs: the pill keeps the test level, and one line under it says where the plan starts', async () => {
    jest.mocked(api.fetchEstimate).mockResolvedValue(result({ planLevel: 'B1' }));
    await render(<EstimateScreen />);
    expect(await screen.findByText('About level A2')).toBeOnTheScreen();
    expect(screen.getByText(PLAN_LINE)).toBeOnTheScreen();
  });

  test('plan level is the test level, or no plan level (an older server): no extra line', async () => {
    jest.mocked(api.fetchEstimate).mockResolvedValue(result({ planLevel: 'A2' }));
    const first = await render(<EstimateScreen />);
    await screen.findByText('About level A2');
    expect(screen.queryByText(/Your plan starts at/)).toBeNull();
    await first.unmount();
    jest.mocked(api.fetchEstimate).mockResolvedValue(result());
    await render(<EstimateScreen />);
    await screen.findByText('About level A2');
    expect(screen.queryByText(/Your plan starts at/)).toBeNull();
  });

  test('starting fresh and "Were you guessing?": no extra line', async () => {
    jest.mocked(api.fetchEstimate).mockResolvedValue(result({ words: 0, cefr: 'A1', startingFresh: true, planLevel: 'B1' }));
    const first = await render(<EstimateScreen />);
    await screen.findByText('You’re starting fresh');
    expect(screen.queryByText(/Your plan starts at/)).toBeNull();
    await first.unmount();
    jest.mocked(api.fetchEstimate).mockResolvedValue(result({ reliable: false, fakesTicked: 9, planLevel: 'B1' }));
    await render(<EstimateScreen />);
    await screen.findByText('Were you guessing?');
    expect(screen.queryByText(/Your plan starts at/)).toBeNull();
  });

  test('loading and a failed count: no extra line', async () => {
    jest.mocked(api.fetchEstimate).mockReturnValue(new Promise(() => {}));
    const first = await render(<EstimateScreen />);
    expect(screen.getByText('Counting…')).toBeOnTheScreen();
    expect(screen.queryByText(/Your plan starts at/)).toBeNull();
    await first.unmount();
    jest.mocked(api.fetchEstimate).mockRejectedValue(new Error('down'));
    await render(<EstimateScreen />);
    await screen.findByText('Could not count your words.');
    expect(screen.queryByText(/Your plan starts at/)).toBeNull();
  });
});

describe('Profile shows the plan level', () => {
  const t = (key: string) => key;
  test('picked Beginner, tested B2: the plan level A2', () => {
    expect(levelName({ cefr: 'B2', planLevel: 'A2', level: 'beginner' }, t as never)).toBe('A2');
  });
  test('an older server (no planLevel): the test level, then the pick', () => {
    expect(levelName({ cefr: 'B2', level: 'beginner' }, t as never)).toBe('B2');
    expect(levelName({ cefr: null, level: 'beginner' } as never, t as never)).toBe('onboarding.level.beginner');
  });
});

describe('the client', () => {
  const paths: string[] = [];
  let body: unknown = {};
  const fetchMock = jest.fn(async (req: Request) => {
    const url = new URL(req.url);
    paths.push(`${req.method} ${url.pathname}${url.search}${req.method === 'POST' ? ` ${await req.text()}` : ''}`);
    return new Response(body === undefined ? null : JSON.stringify(body), { status: body === undefined ? 204 : 200, headers: { 'Content-Type': 'application/json' } });
  });
  const track = jest.fn();
  const client = createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: fetchMock as unknown as typeof fetch, analytics: { track, person: jest.fn() } });
  beforeEach(() => {
    paths.length = 0;
    track.mockClear();
  });

  test('asks for Kai’s messages with flow 3 (the first-round message and the kind fit)', async () => {
    body = { notice: null };
    await client.fetchKaiNotice();
    expect(paths).toEqual(['GET /v1/kai/notice?flow=3']);
  });

  test('the estimate request carries the pick; without one, none', async () => {
    body = result();
    await client.fetchEstimate('es', { A: [], B: [] }, 'advanced');
    await client.fetchEstimate('es', { A: [], B: [] });
    expect(paths).toEqual(['POST /v1/word-test/estimate {"language":"es","known":{"A":[],"B":[]},"level":"advanced"}', 'POST /v1/word-test/estimate {"language":"es","known":{"A":[],"B":[]}}']);
  });

  test('kai_notice_shown says which message it was: kind and first_round (from the message the client read)', async () => {
    body = { notice: { id: 'n1', kind: 'fit', step: 1, part: 'tell', firstRound: true, lines: [{ text: 'Congrats' }] } };
    await client.fetchKaiNotice();
    body = { notice: { id: 'n2', kind: 'hard', step: 1, part: 'ask', lines: [{ text: 'Shall I?' }] } };
    await client.fetchKaiNotice();
    body = undefined;
    await client.seenKaiNotice('n1');
    await client.seenKaiNotice('n2');
    expect(track).toHaveBeenCalledWith('kai_notice_shown', { notice_id: 'n1', kind: 'fit', first_round: true });
    expect(track).toHaveBeenCalledWith('kai_notice_shown', { notice_id: 'n2', kind: 'hard', first_round: false });
    expect(paths.slice(2)).toEqual(['POST /v1/kai/notice/n1/seen ', 'POST /v1/kai/notice/n2/seen ']);
  });
});

describe('the "What changed" card after a deck-fit check', () => {
  const card = { state: 'done' as const, added: [], harder: 0, changed: 1, removed: [], easier: 1, kept: 5 };
  test('easier decks have their own row (not counted again as "other words"), and the other decks already fit', async () => {
    await render(<PlanChangeCard card={card} />);
    expect(screen.getByText('1 deck is easier now')).toBeOnTheScreen();
    expect(screen.queryByTestId('plan-change-changed')).toBeNull();
    expect(screen.getByText('Your other next decks already fit you.')).toBeOnTheScreen();
  });
  test('harder and other words still show; with nothing kept the started-decks line stays', async () => {
    await render(<PlanChangeCard card={{ state: 'done', added: [], harder: 2, changed: 2, removed: [], easier: 1 }} />);
    expect(screen.getByText('2 decks are one step harder')).toBeOnTheScreen();
    expect(screen.getByText('1 deck has other words')).toBeOnTheScreen();
    expect(screen.getByText('1 deck is easier now')).toBeOnTheScreen();
    expect(screen.getByText('Decks you already started did not change.')).toBeOnTheScreen();
    expect(screen.queryByText('Your other next decks already fit you.')).toBeNull();
  });
});
