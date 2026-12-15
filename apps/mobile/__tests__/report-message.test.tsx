import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import type { ReviewCard } from '@/api/client';
import KaiTab from '@/app/(tabs)/kai';
import OnboardingKai from '@/app/onboarding/kai';
import UseItScreen from '@/app/use-it/[id]';
import { api } from '@/auth/boot';
import { ChatBubble } from '@/components/chat/chat-bubble';
import { ENGLISH_SCRIPT } from '@/onboarding/kai-script';
import { resetAnswers, setAnswers } from '@/onboarding/store';
import { setRound } from '@/review/round-store';

// Report a message of Kai, on Android only (Google Play's rule; Hamid, 2026-12-15: "Yes, Android only").
// openspec: android-report-message. iPhone and web must stay exactly as they were.
jest.mock('expo-router', () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
  return {
    Stack: { Screen: () => null },
    useRouter: () => router,
    usePathname: () => '/kai',
    useLocalSearchParams: () => ({ id: 'c1' }),
    useFocusEffect: (effect: () => (() => void) | void) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
  };
});
jest.mock('@/auth/me-store', () => ({ useMe: () => ({ id: 'user-1', isGuest: true, createdAt: '' }) }));
jest.mock('@/auth/boot', () => {
  // Every call the three chats make on the way; a test sets the ones it needs.
  const calls: Record<string, jest.Mock> = {};
  return { api: new Proxy(calls, { get: (all, name: string) => (all[name] ??= jest.fn(async () => undefined)) }) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const realOS = Platform.OS;
const setOS = (os: typeof Platform.OS) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
const card: ReviewCard = { id: 'c1', deckId: 'd1', deckTopic: 'Work', word: 'deadline', translation: 'plazo', example: 'The deadline is Friday.', exampleTranslation: 'El plazo es el viernes.', stage: 0, canUseIt: true };
const REPORT = 'Report this message';
const buttons = () => screen.queryAllByRole('button', { name: REPORT });

beforeEach(() => {
  mockApi.reportMessage.mockReset().mockResolvedValue(undefined);
  mockApi.fetchKaiChat.mockResolvedValue({ messages: [{ id: 'm1', from: 'kai', text: 'A note about **deadline**.', translation: null, createdAt: '2026-12-15T10:00:00Z' }, { id: 'm2', from: 'user', text: 'Thanks', translation: null, createdAt: '2026-12-15T10:01:00Z' }], options: [], translationOn: false, nativeLanguage: 'es' } as never);
  mockApi.openKaiChat.mockResolvedValue({ ok: false, error: 'failed' });
  mockApi.fetchUseItScript.mockRejectedValue(new Error('down')); // the built-in English lines
  mockApi.fetchKaiScript.mockResolvedValue({ native: ENGLISH_SCRIPT, learning: ENGLISH_SCRIPT });
  mockApi.fetchKaiNotice.mockResolvedValue(null as never);
  resetAnswers();
  setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'es', name: 'Spanish' }, level: 'intermediate' });
  setRound([card]);
});
afterEach(() => setOS(realOS));

const open = async () => {
  setOS('android');
  await render(<ChatBubble chat="kai_tab" from="kai" text="The **deadline** is today." translation="El plazo es hoy." showTranslation={false} />);
  await fireEvent.press(screen.getByRole('button', { name: REPORT }));
};
const send = () => screen.getByRole('button', { name: 'Send report' });

describe('where the button is', () => {
  test('Android: on a message of Kai, not on the learner’s', async () => {
    setOS('android');
    const view = await render(<ChatBubble chat="kai_tab" from="kai" text="Hi" />);
    expect(buttons()).toHaveLength(1);
    await view.rerender(<ChatBubble chat="kai_tab" from="user" text="Hi" />);
    expect(buttons()).toHaveLength(0);
  });

  test.each(['ios', 'web'] as const)('%s: no button, and the bubble is the same plain view as without this change', async (os) => {
    setOS(os);
    const view = await render(<ChatBubble chat="kai_tab" from="kai" text="Hi **Maya**" />);
    expect(buttons()).toHaveLength(0);
    const root = view.toJSON() as { props: Record<string, unknown>; children: unknown[] };
    expect(root.props.accessibilityLabel).toBe('Kai: Hi Maya'); // the bubble itself is the outermost view: nothing is around it
    expect(root.children).toHaveLength(1); // only its text
  });

  const chats = [
    ['the Kai tab', <KaiTab key="k" />, 'Kai: A note about deadline.', 'kai_tab'],
    ['Make a sentence', <UseItScreen key="u" />, /^Kai: Write one sentence/, 'make_sentence'],
    ['the onboarding chat', <OnboardingKai key="o" />, /^Kai: /, 'onboarding'],
  ] as const;

  test.each(chats)('Android, %s: every message of Kai has it, and the report says which chat', async (_, screenOf, line, chat) => {
    setOS('android');
    await render(screenOf);
    await waitFor(() => expect(screen.getAllByLabelText(line).length).toBeGreaterThan(0));
    // Make a sentence also shows the word itself ("Kai: deadline, plazo"): a card, not a message.
    await waitFor(() => expect(buttons()).toHaveLength(screen.getAllByLabelText(/^Kai: (?!deadline, plazo)/).length));
    await fireEvent.press(buttons()[0]!);
    await fireEvent.press(screen.getByRole('radio', { name: 'Something else' }));
    await fireEvent.press(send());
    await waitFor(() => expect(mockApi.reportMessage).toHaveBeenCalledWith(expect.objectContaining({ chat, reason: 'other' })));
  });

  test.each(chats)('iPhone, %s: nothing new', async (_, screenOf, line) => {
    setOS('ios');
    await render(screenOf);
    await waitFor(() => expect(screen.getAllByLabelText(line).length).toBeGreaterThan(0));
    expect(buttons()).toHaveLength(0);
  });
});

describe('the sheet', () => {
  test('four reasons; Send waits for a reason; then the report goes out and the sheet says thank you', async () => {
    await open();
    expect(screen.getByText('What is wrong with this message?')).toBeOnTheScreen();
    expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['Offensive or harmful', 'Sexual content', 'Wrong information', 'Something else']);
    expect(send()).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Wrong information' }));
    expect(send()).toBeEnabled();
    await fireEvent.press(send());
    await waitFor(() => expect(screen.getByText('Thank you. We got your report.')).toBeOnTheScreen());
    expect(mockApi.reportMessage).toHaveBeenCalledTimes(1);
    expect(mockApi.reportMessage).toHaveBeenCalledWith({ chat: 'kai_tab', text: 'The **deadline** is today.', translation: 'El plazo es hoy.', reason: 'wrong' });
    expect(screen.queryByRole('radio')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('report-sheet')).toBeNull();
  });

  test('a report that does not arrive: no thank you, a kind line, and Send works again', async () => {
    mockApi.reportMessage.mockRejectedValueOnce(new Error('down'));
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Offensive or harmful' }));
    await fireEvent.press(send());
    await waitFor(() => expect(screen.getByText('We could not send it. Try again.')).toBeOnTheScreen());
    expect(screen.queryByText('Thank you. We got your report.')).toBeNull();
    await fireEvent.press(send());
    await waitFor(() => expect(screen.getByText('Thank you. We got your report.')).toBeOnTheScreen());
  });

  test('two quick taps on Send make one report', async () => {
    let arrived = () => {};
    mockApi.reportMessage.mockReturnValue(new Promise<void>((done) => (arrived = done)));
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: 'Something else' }));
    await fireEvent.press(send());
    await fireEvent.press(send());
    expect(mockApi.reportMessage).toHaveBeenCalledTimes(1);
    await act(async () => arrived());
  });

  test('it can be closed with nothing sent', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('report-sheet')).toBeNull();
    expect(mockApi.reportMessage).not.toHaveBeenCalled();
  });
});
