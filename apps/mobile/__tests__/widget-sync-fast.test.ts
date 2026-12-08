import { api } from '@/auth/boot';
import { syncWidget } from '@/widgets/sync';
import type { WidgetProps } from '@/widgets/timeline';

// Speed (batch 0, 2026-12-08): the widget took 5 to 6 seconds to show. Every time the app came to the front it
// wrote the whole 7-day timeline again (about 340 entries), and iOS draws a new timeline again from the start.
// So: the same timeline is never written twice, and the words never wait for slow picture downloads.
const mockUpdateTimeline = jest.fn();
jest.mock('@/widgets/lockwords-widget', () => ({ __esModule: true, default: { updateTimeline: (...a: unknown[]) => mockUpdateTimeline(...a) } }));
jest.mock('@/widgets/kai-files', () => ({
  kaiFiles: jest.fn(async () => ({ greeting: 'g', idle: 'i', thinking: 't', speaking: 's', celebrate: 'c' })),
  kaiColorFiles: jest.fn(async () => undefined),
}));
const mockSavePictures = jest.fn(async (_slots: unknown): Promise<Record<string, string>> => ({}));
const mockSavedPictures = jest.fn((_slots: unknown): Record<string, string> => ({}));
jest.mock('@/widgets/pictures', () => ({ savePictures: (s: unknown) => mockSavePictures(s), savedPictures: (s: unknown) => mockSavedPictures(s) }));
jest.mock('@/auth/boot', () => ({ api: { fetchWidgetPlan: jest.fn() } }));
jest.mock('@/auth/me-store', () => ({ getMe: jest.fn(() => ({ id: 'u1' })) }));

const mockApi = jest.mocked(api);
const now = new Date('2026-11-25T09:10:00Z');
const slot = (at: string, n: number) => ({ at, cardId: `c${n}`, word: `w${n}`, translation: `t${n}`, look: 1, imageUrl: `https://x.test/pictures/p${n}` });
const plan = { slots: [slot('2026-11-25T09:00:00.000Z', 1), slot('2026-11-25T09:30:00.000Z', 2)], endsAt: '2026-11-25T10:00:00.000Z' };
const propsOf = (call: number) => (mockUpdateTimeline.mock.calls[call]![0] as { props: WidgetProps }[]).map((e) => e.props);

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});

test('the same timeline is not written again when the app comes back to the front', async () => {
  mockApi.fetchWidgetPlan.mockResolvedValue(plan);
  await syncWidget(now);
  await syncWidget(now);
  await syncWidget(now);
  expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);
});

test('a changed plan is written', async () => {
  mockApi.fetchWidgetPlan.mockResolvedValue(plan);
  await syncWidget(now);
  mockApi.fetchWidgetPlan.mockResolvedValue({ ...plan, slots: [plan.slots[0]!, { ...plan.slots[1]!, look: 2 }] });
  await syncWidget(now);
  expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);
  expect(propsOf(0)[1]).toMatchObject({ look: 2 });
});

test('slow picture downloads: the words go out at once with the pictures already saved, the rest follow', async () => {
  jest.useFakeTimers();
  mockApi.fetchWidgetPlan.mockResolvedValue({ ...plan, endsAt: '2026-11-25T10:30:00.000Z' });
  mockSavedPictures.mockReturnValue({ c1: 'file:///w/pic-p1.webp' });
  let finish!: (p: Record<string, string>) => void;
  mockSavePictures.mockReturnValue(new Promise((r) => (finish = r)));
  const done = syncWidget(now);
  await jest.advanceTimersByTimeAsync(2000);
  await done;
  expect(mockUpdateTimeline).toHaveBeenCalledTimes(1);
  expect(propsOf(0)[0]).toMatchObject({ word: 'w1', picture: 'file:///w/pic-p1.webp' });
  expect(propsOf(0)[1]!.picture).toBeUndefined();
  finish({ c1: 'file:///w/pic-p1.webp', c2: 'file:///w/pic-p2.webp' });
  await jest.advanceTimersByTimeAsync(0);
  expect(mockUpdateTimeline).toHaveBeenCalledTimes(2);
  expect(propsOf(1)[1]).toMatchObject({ picture: 'file:///w/pic-p2.webp' });
});
