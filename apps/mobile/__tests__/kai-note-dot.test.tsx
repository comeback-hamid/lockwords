import { act, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { track } from '@/analytics';
import TabsLayout from '@/app/(tabs)/_layout';
import { api } from '@/auth/boot';
import { forgetKaiDot, kaiNoteRead, loadKaiDot, noteShown } from '@/kai-tab/dot';
import { clearKaiNotice, forgetKaiNoticeRead } from '@/review/kai-notice';

// Kai chat step 1 (Hamid, 2026-12-14; docs/product.md 7.3a, docs/v2/contract.md 13d): the dot on the Kai tab is back
// for the daily note. It is on when the server says today's note is ready and not read, or when Kai's message after a
// round waits. Never while the Kai tab is on screen. Opening the Kai tab reads the note.
let mockPath = '/review';
jest.mock('expo-router', () => ({ usePathname: () => mockPath, Redirect: () => null }));
jest.mock('expo-router/native-tabs', () => {
  const { View, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const part = (testID: string) => {
    const Part = (props: Record<string, unknown>) => <View testID={testID} {...props} />;
    return Part;
  };
  const Trigger = Object.assign(part('tab'), {
    Label: ({ children }: { children: string }) => <Text testID="tab-label">{children}</Text>,
    Icon: ({ src }: { src: unknown }) => <View testID="tab-icon" accessibilityHint={JSON.stringify(src)} />,
  });
  return { NativeTabs: Object.assign(part('tabs'), { Trigger }) };
});
jest.mock('@/analytics', () => ({ track: jest.fn() }));
jest.mock('@/feel/tab-tap', () => ({ useTabTap: jest.fn() }));
jest.mock('@/onboarding/finished', () => ({ useOnboardingFinished: () => true }));
jest.mock('@/review/dot', () => ({ useReviewDot: () => false, clearReviewDot: jest.fn() }));
jest.mock('@/review/round-store', () => ({ useRound: () => ({ phase: 'cards' }) }));
jest.mock('@/decks/plan-cache', () => ({ preloadPlan: jest.fn() }));
jest.mock('@/kai-tab/preload', () => ({ preloadKai: jest.fn() }));
jest.mock('@/auth/boot', () => ({ api: { fetchKaiDot: jest.fn(), fetchKaiNotice: jest.fn() } }));

const mockApi = jest.mocked(api);
const dot = (note: 'making' | 'ready' | 'read' | null, notice = false) => ({ dot: note === 'ready' || notice, opener: null, notice, note });
const kaiIcon = () => screen.getAllByTestId('tab-icon')[2]!.props.accessibilityHint as string;
const settle = async (ms = 10) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};
const tellNotice = { id: 'n1', kind: 'easy', step: 1, part: 'tell', lines: [{ text: 'x' }], options: [] } as never;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockPath = '/review';
  forgetKaiDot();
  clearKaiNotice();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }) as never);
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.fetchKaiDot.mockResolvedValue(dot(null) as never);
});
afterEach(() => {
  forgetKaiNoticeRead();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the dot on the Kai tab for the daily note', () => {
  test('a note that is ready and not read gives the dot, and it is counted once', async () => {
    mockApi.fetchKaiDot.mockResolvedValue(dot('ready') as never);
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).toMatch(/kai-dot/);
    expect(jest.mocked(track).mock.calls.filter(([name]) => name === 'kai_dot_shown')).toEqual([['kai_dot_shown', { why: 'note' }]]);
  });

  test('the Kai tab opens: the note is read and the dot is gone, also back on another tab', async () => {
    mockApi.fetchKaiDot.mockResolvedValue(dot('ready') as never);
    const view = await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).toMatch(/kai-dot/);
    mockPath = '/kai';
    mockApi.fetchKaiDot.mockResolvedValue(dot('read') as never);
    await act(async () => kaiNoteRead()); // the Kai tab says it is on screen
    await view.rerender(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
    mockPath = '/review';
    await view.rerender(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
  });

  test('never a dot while the Kai tab is on screen', async () => {
    mockPath = '/kai';
    mockApi.fetchKaiDot.mockResolvedValue(dot('ready') as never);
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
    expect(track).not.toHaveBeenCalledWith('kai_dot_shown', expect.anything());
  });

  test('the note is still being made: no dot, and the app asks once more after 10 seconds', async () => {
    mockApi.fetchKaiDot.mockResolvedValueOnce(dot('making') as never).mockResolvedValue(dot('ready') as never);
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
    expect(mockApi.fetchKaiDot).toHaveBeenCalledTimes(1);
    await settle(9000);
    expect(mockApi.fetchKaiDot).toHaveBeenCalledTimes(1);
    await settle(1500);
    expect(mockApi.fetchKaiDot).toHaveBeenCalledTimes(2);
    expect(kaiIcon()).toMatch(/kai-dot/);
  });

  test('still being made at the second ask: the app does not ask a third time by itself', async () => {
    mockApi.fetchKaiDot.mockResolvedValue(dot('making') as never);
    await render(<TabsLayout />);
    await settle(60_000);
    expect(mockApi.fetchKaiDot).toHaveBeenCalledTimes(2);
    expect(kaiIcon()).not.toMatch(/kai-dot/);
  });

  test('only a level message waits: the dot is on', async () => {
    mockApi.fetchKaiDot.mockResolvedValue(dot('read') as never);
    mockApi.fetchKaiNotice.mockResolvedValue(tellNotice);
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).toMatch(/kai-dot/);
    expect(track).toHaveBeenCalledWith('kai_dot_shown', { why: 'notice' });
  });

  test('a request that fails changes nothing: the dot stays as it was', async () => {
    mockApi.fetchKaiDot.mockResolvedValue(dot('ready') as never);
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).toMatch(/kai-dot/);
    mockApi.fetchKaiDot.mockRejectedValue(new Error('offline'));
    await act(async () => loadKaiDot());
    expect(kaiIcon()).toMatch(/kai-dot/);
    // And with no answer at all at the start there is no dot.
    forgetKaiDot();
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
  });

  test('a server from before the note (no `note` field): no dot for the opener, as before', async () => {
    mockApi.fetchKaiDot.mockResolvedValue({ dot: true, opener: 'new', notice: false } as never);
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
  });

  test('the dot is asked for again when the app comes to the front', async () => {
    let onChange: ((s: string) => void) | undefined;
    jest.mocked(AppState.addEventListener).mockImplementation(((_: string, l: (s: string) => void) => ((onChange = l), { remove: jest.fn() })) as never);
    await render(<TabsLayout />);
    await settle();
    expect(kaiIcon()).not.toMatch(/kai-dot/);
    mockApi.fetchKaiDot.mockResolvedValue(dot('ready') as never);
    await act(async () => onChange!('active'));
    await settle();
    expect(kaiIcon()).toMatch(/kai-dot/);
  });
});

describe('kai_note_shown', () => {
  test('counted once for a note, with its kind; not for another kind of message', async () => {
    const note = { id: 'o1', kind: 'note' as const, noteKind: 'close_word' as const, asks: false, day: '2026-12-14', answered: false };
    await noteShown(note);
    await noteShown(note);
    await noteShown({ id: 'o2', kind: 'praise' as const, day: '2026-12-15', answered: false });
    expect(jest.mocked(track).mock.calls).toEqual([['kai_note_shown', { note_kind: 'close_word', asks: false }]]);
    await noteShown({ ...note, id: 'o3', noteKind: 'idiom' as const, asks: true, day: '2026-12-15' });
    expect(track).toHaveBeenLastCalledWith('kai_note_shown', { note_kind: 'idiom', asks: true });
  });
});
