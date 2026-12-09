// Bug (iOS e2e pass, 2026-12-08): the tabs read Kai's chat ahead when the app starts, before a new learner's onboarding
// saved the profile. That chat had no own language and the "no profile" translation default (on), and the Kai tab used
// it for 5 minutes: a new Intermediate learner found the translation switch on, with no language code on it.
// Onboarding now forgets what was read ahead when it finishes (src/app/onboarding/kai.tsx).
import { api } from '@/auth/boot';
import { forgetPreloadedKai, preloadKai, takePreloadedChat, takePreloadedOpener } from '@/kai-tab/preload';

jest.mock('@/auth/boot', () => ({ api: { fetchKaiChat: jest.fn(), fetchKaiOpener: jest.fn() } }));
const mockApi = jest.mocked(api);

beforeEach(() => {
  forgetPreloadedKai();
  mockApi.fetchKaiChat.mockResolvedValue({ messages: [], translationOn: true, nativeLanguage: null } as never);
  mockApi.fetchKaiOpener.mockResolvedValue({ lines: [] } as never);
});

test('forgotten: a read ahead is not used, the Kai tab reads the chat again', async () => {
  await preloadKai();
  forgetPreloadedKai();
  expect(takePreloadedChat()).toBeNull();
  expect(await takePreloadedOpener()).toBeNull();
});

test('a read still on its way when it is forgotten is not kept either', async () => {
  let answer!: (v: unknown) => void;
  mockApi.fetchKaiChat.mockReturnValue(new Promise((r) => (answer = r)) as never);
  const reading = preloadKai();
  forgetPreloadedKai();
  answer({ messages: [], translationOn: true, nativeLanguage: null });
  await reading;
  expect(takePreloadedChat()).toBeNull();
});

test('a read ahead that was not forgotten is used, as before', async () => {
  await preloadKai();
  expect(takePreloadedChat()).toEqual(expect.objectContaining({ translationOn: true }));
});
