import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import type { ReviewCard } from '@/api/client';
import KaiTab from '@/app/(tabs)/kai';
import OnboardingKai from '@/app/onboarding/kai';
import UseItScreen from '@/app/use-it/[id]';
import { api } from '@/auth/boot';
import { ChatBubble } from '@/components/chat/chat-bubble';
import { KaiHeader } from '@/components/chat/kai-header';
import { forgetReportFlag } from '@/components/chat/report-flag';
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
const FLAG = 'Report Kai’s messages';
const flags = () => screen.queryAllByRole('button', { name: FLAG });
const hold = (line: string | RegExp) => fireEvent(screen.getAllByLabelText(line)[0]!, 'longPress');

beforeEach(() => {
  forgetReportFlag();
  mockApi.fetchReportFlag.mockReset().mockResolvedValue(true);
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
  await hold('Kai: The deadline is today.');
};
const send = () => screen.getByRole('button', { name: 'Send report' });

const chats = [
  ['the Kai tab', <KaiTab key="k" />, 'Kai: A note about deadline.', 'kai_tab'],
  ['Make a sentence', <UseItScreen key="u" />, /^Kai: Write one sentence/, 'make_sentence'],
  ['the onboarding chat', <OnboardingKai key="o" />, /^Kai: /, 'onboarding'],
] as const;

describe('the flag on top', () => {
  test.each(chats)('Android, %s: one flag in the whole chat, and the report says which chat', async (_, screenOf, line, chat) => {
    setOS('android');
    await render(screenOf);
    await waitFor(() => expect(screen.getAllByLabelText(line).length).toBeGreaterThan(0));
    await waitFor(() => expect(flags()).toHaveLength(1));
    await fireEvent.press(flags()[0]!);
    expect(screen.getByText('What is wrong with Kai’s messages?')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Something else' }));
    await fireEvent.press(send());
    await waitFor(() => expect(mockApi.reportMessage).toHaveBeenCalledWith(expect.objectContaining({ chat, reason: 'other' })));
  });

  test.each(chats)('iPhone, %s: nothing new, and the server is not asked', async (_, screenOf, line) => {
    setOS('ios');
    await render(screenOf);
    await waitFor(() => expect(screen.getAllByLabelText(line).length).toBeGreaterThan(0));
    expect(flags()).toHaveLength(0);
    await hold(line);
    expect(screen.queryByTestId('report-sheet')).toBeNull();
    expect(mockApi.fetchReportFlag).not.toHaveBeenCalled();
  });

  const said = (n: number, text = (i: number) => `Line ${i}`) => Array.from({ length: n }, (_, i) => ({ from: 'kai' as const, text: text(i + 1), translation: i === n - 1 ? 'Última' : null }));
  const press = async (report: Parameters<typeof KaiHeader>[0]['report']) => {
    setOS('android');
    await render(<KaiHeader report={report} />);
    await waitFor(() => expect(flags()).toHaveLength(1));
    await fireEvent.press(flags()[0]!);
    await fireEvent.press(screen.getByRole('radio', { name: 'Wrong information' }));
    await fireEvent.press(send());
    await waitFor(() => expect(mockApi.reportMessage).toHaveBeenCalledTimes(1));
    return mockApi.reportMessage.mock.calls[0]![0];
  };

  test('it sends the last 5 messages of Kai, oldest first, and nothing the learner wrote', async () => {
    const report = await press({ chat: 'kai_tab', messages: [...said(7), { from: 'user', text: 'My secret' }] });
    expect(report).toEqual({ chat: 'kai_tab', text: 'Line 3\n\nLine 4\n\nLine 5\n\nLine 6\n\nLine 7', translation: 'Última', reason: 'wrong' });
  });

  test('very long messages: the newest 4,000 letters, as the server takes no more', async () => {
    const report = await press({ chat: 'kai_tab', messages: said(5, (i) => String(i).repeat(1500)) });
    expect(report.text).toHaveLength(4000);
    expect(report.text.endsWith('5'.repeat(1500))).toBe(true);
  });

  test('no flag before Kai has said something', async () => {
    setOS('android');
    await render(<KaiHeader report={{ chat: 'onboarding', messages: [{ from: 'user', text: 'Hi' }] }} />);
    await waitFor(() => expect(mockApi.fetchReportFlag).toHaveBeenCalled());
    expect(flags()).toHaveLength(0);
  });
});

describe('the server switch', () => {
  test.each(chats)('off, %s: no flag, but press and hold still reports (Google asks for a way to report in the live app too)', async (_, screenOf, line, chat) => {
    mockApi.fetchReportFlag.mockResolvedValue(false);
    setOS('android');
    await render(screenOf);
    await waitFor(() => expect(screen.getAllByLabelText(line).length).toBeGreaterThan(0));
    await waitFor(() => expect(mockApi.fetchReportFlag).toHaveBeenCalled());
    await act(async () => {});
    expect(flags()).toHaveLength(0);
    await hold(line);
    await fireEvent.press(screen.getByRole('radio', { name: 'Offensive or harmful' }));
    await fireEvent.press(send());
    await waitFor(() => expect(mockApi.reportMessage).toHaveBeenCalledWith(expect.objectContaining({ chat, reason: 'offensive' })));
  });

  test('no answer from the server: the flag shows', async () => {
    mockApi.fetchReportFlag.mockRejectedValue(new Error('down'));
    setOS('android');
    await render(<KaiHeader report={{ chat: 'kai_tab', messages: [{ from: 'kai', text: 'Hi' }] }} />);
    await waitFor(() => expect(flags()).toHaveLength(1));
  });

  test('it is asked once per app start, not for every chat', async () => {
    setOS('android');
    const header = <KaiHeader report={{ chat: 'kai_tab', messages: [{ from: 'kai', text: 'Hi' }] }} />;
    const first = await render(header);
    await waitFor(() => expect(flags()).toHaveLength(1));
    await first.unmount();
    await render(header);
    expect(flags()).toHaveLength(1);
    expect(mockApi.fetchReportFlag).toHaveBeenCalledTimes(1);
  });
});

describe('a message', () => {
  test('Android: nothing is drawn next to it; press and hold works on Kai’s, not on the learner’s', async () => {
    setOS('android');
    const view = await render(<ChatBubble chat="kai_tab" from="user" text="Hi" />);
    await fireEvent(screen.getByLabelText('You: Hi'), 'longPress');
    expect(screen.queryByTestId('report-sheet')).toBeNull();
    await view.rerender(<ChatBubble chat="kai_tab" from="kai" text="Hi" />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    await hold('Kai: Hi');
    expect(screen.getByTestId('report-sheet')).toBeOnTheScreen();
  });

  test('a screen reader can report it too', async () => {
    setOS('android');
    await render(<ChatBubble chat="kai_tab" from="kai" text="Hi" />);
    const bubble = screen.getByLabelText('Kai: Hi');
    expect(bubble.props.accessibilityActions).toEqual([{ name: 'longpress', label: 'Report this message' }]);
    await fireEvent(bubble, 'accessibilityAction', { nativeEvent: { actionName: 'longpress' } });
    expect(screen.getByTestId('report-sheet')).toBeOnTheScreen();
  });

  test.each(['ios', 'web'] as const)('%s: the bubble is the same plain view as without this change', async (os) => {
    setOS(os);
    const view = await render(<ChatBubble chat="kai_tab" from="kai" text="Hi **Maya**" />);
    const root = view.toJSON() as { props: Record<string, unknown>; children: unknown[] };
    expect(root.props.accessibilityLabel).toBe('Kai: Hi Maya'); // the bubble itself is the outermost view: nothing is around it
    expect(root.props.accessibilityActions).toBeUndefined();
    expect(root.children).toHaveLength(1); // only its text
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
