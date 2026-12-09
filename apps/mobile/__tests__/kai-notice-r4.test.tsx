import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { Refused } from '@/api/refused';
import KaiNoticeScreen from '@/app/review/kai-notice';
import { api } from '@/auth/boot';
import { clearKaiNotice, forgetKaiNoticeRead, getKaiNotice, isKaiNoticeUnread } from '@/review/kai-notice';
import type { KaiNotice } from '@/review/types';

// Round 4, part B (docs/v2/round-4.md; docs/v2/contract.md 12b): Kai's message, flow 2. A `tell` message (OK 👍), an
// `ask` message (Yes changes the decks, then the `changed` message with the card), and the text box with the mic.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/auth/boot', () => ({
  api: {
    fetchKaiNotice: jest.fn(),
    replyKaiNotice: jest.fn(),
    answerKaiNotice: jest.fn(),
    seenKaiNotice: jest.fn(),
    fetchKaiChat: jest.fn(),
    setKaiTranslation: jest.fn(),
    sendKaiMessage: jest.fn(),
    fetchPlanChange: jest.fn(),
    planChanged: jest.fn(),
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/new-words/chat', () => ({ ...jest.requireActual('@/new-words/chat'), typingMs: () => 0 }));
jest.mock('@/new-words/plan-change', () => ({ ...jest.requireActual('@/new-words/plan-change'), CHANGE_POLL_MS: 10 }));

const mockApi = jest.mocked(api);
const tell: KaiNotice = { id: 't1', kind: 'easy', step: 1, part: 'tell', lines: [{ text: 'I see these words are **easy** for you. I’m watching your next **20** words.' }], options: [{ key: 'ok', text: 'OK 👍' }] };
const ask: KaiNotice = {
  id: 'a1',
  kind: 'easy',
  step: 2,
  part: 'ask',
  lines: [{ text: 'They are still **easy**. Shall I make your next decks harder?' }],
  options: [{ key: 'yes', text: 'Yes, change them' }, { key: 'no', text: 'No, keep them' }],
};
const changed: KaiNotice = { id: 'a1', kind: 'easy', step: 2, part: 'changed', lines: [{ text: 'Done! Your decks are harder now.' }], changed: ['Decks one step harder: 8'], planChanged: { state: 'done', added: [], harder: 8, changed: 0, removed: [] } };
const open = async (notice: KaiNotice) => {
  mockApi.fetchKaiNotice.mockResolvedValue(notice);
  await render(<KaiNoticeScreen />);
};
const said = (text: string) => waitFor(() => expect(screen.getByLabelText(`Kai: ${text}`)).toBeOnTheScreen());

beforeEach(() => {
  jest.clearAllMocks();
  clearKaiNotice();
  mockApi.seenKaiNotice.mockResolvedValue(undefined);
  mockApi.fetchKaiChat.mockResolvedValue({ messages: [], options: [], translationOn: false, nativeLanguage: 'es' } as never);
});

// Walkthrough 2026-12-08, #12: the Kai tab dot is for an unread message. A question the learner opened is read, also
// while it waits for its answer.
test('an ask message that shows on screen is read: the Kai tab loses its dot, the message stays', async () => {
  forgetKaiNoticeRead();
  expect(isKaiNoticeUnread(ask)).toBe(true);
  await open(ask);
  await said('They are still easy. Shall I make your next decks harder?');
  await waitFor(() => expect(isKaiNoticeUnread(ask)).toBe(false));
  expect(isKaiNoticeUnread(changed)).toBe(true); // the answer to it is a new message
  forgetKaiNoticeRead();
});

test('a tell message: seen once when shown; OK 👍 closes the chat (the next round starts) and nothing more is asked', async () => {
  await open(tell);
  await said('I see these words are easy for you. I’m watching your next 20 words.');
  await waitFor(() => expect(mockApi.seenKaiNotice).toHaveBeenCalledWith('t1'));
  expect(screen.getByLabelText('Message')).toBeOnTheScreen(); // the text box (and the mic)
  mockApi.replyKaiNotice.mockResolvedValue({ lines: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'OK 👍' }));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(getKaiNotice()).toBeNull();
  expect(mockApi.seenKaiNotice).toHaveBeenCalledTimes(1);
});

test('an ask message: seen once (a showing); Yes starts the change, then the "What changed" card and Show my plan', async () => {
  await open(ask);
  await said('They are still easy. Shall I make your next decks harder?');
  await waitFor(() => expect(mockApi.seenKaiNotice).toHaveBeenCalledWith('a1'));
  mockApi.replyKaiNotice.mockResolvedValue({ lines: [{ text: 'OK, I’m changing your decks now…' }], planChange: { id: 'p1', state: 'working' } });
  mockApi.fetchPlanChange.mockResolvedValueOnce('working').mockResolvedValue('done');
  mockApi.fetchKaiNotice.mockResolvedValue(changed);
  await fireEvent.press(screen.getByRole('button', { name: 'Yes, change them' }));
  expect(mockApi.replyKaiNotice).toHaveBeenCalledWith('a1', 'yes', 'Yes, change them'); // build 12: with the option's text
  await said('OK, I’m changing your decks now…');
  await said('Done! Your decks are harder now.');
  await waitFor(() => expect(screen.getByTestId('plan-change-card')).toBeOnTheScreen());
  expect(mockApi.fetchPlanChange).toHaveBeenCalledWith('p1');
  await waitFor(() => expect(mockApi.seenKaiNotice).toHaveBeenCalledTimes(2)); // the changed message was seen too
  expect(screen.getByRole('button', { name: 'Show my plan' })).toBeOnTheScreen();
});

test('No: Kai says we keep going; nothing left to tap', async () => {
  await open(ask);
  await said('They are still easy. Shall I make your next decks harder?');
  mockApi.replyKaiNotice.mockResolvedValue({ lines: [{ text: 'OK, we keep going.' }] });
  await fireEvent.press(screen.getByRole('button', { name: 'No, keep them' }));
  await said('OK, we keep going.');
  expect(screen.queryByRole('button', { name: 'Yes, change them' })).toBeNull();
  expect(getKaiNotice()).toBeNull();
});

test('closed before (409): the chat ends quietly', async () => {
  await open(ask);
  await said('They are still easy. Shall I make your next decks harder?');
  mockApi.replyKaiNotice.mockRejectedValue(new Refused(409));
  await fireEvent.press(screen.getByRole('button', { name: 'Yes, change them' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Yes, change them' })).toBeNull());
  expect(screen.queryByText('Could not save. Try again.')).toBeNull();
});

test('typed text goes to Kai with the message; on a question it is the answer, and a plan change ends with the card', async () => {
  await open(ask);
  await said('They are still easy. Shall I make your next decks harder?');
  mockApi.sendKaiMessage.mockResolvedValue({ ok: true, turn: { messages: [{ id: 'm1', from: 'kai', text: 'Sure, only the work words.', planChange: { id: 'p2', state: 'working' } }] } } as never);
  mockApi.fetchPlanChange.mockResolvedValue('done');
  mockApi.planChanged.mockResolvedValue({ ok: true, turn: { messages: [{ id: 'm2', from: 'kai', text: 'Your work decks are harder now.', planChanged: { state: 'done', added: [], harder: 3, changed: 0, removed: [] } }] } } as never);
  await fireEvent.changeText(screen.getByLabelText('Message'), 'a bit harder, but only the work words');
  await act(async () => void fireEvent(screen.getByLabelText('Message'), 'submitEditing'));
  await waitFor(() => expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('a bit harder, but only the work words', 'a1'));
  await said('Sure, only the work words.');
  await said('Your work decks are harder now.');
  await waitFor(() => expect(screen.getByTestId('plan-change-card')).toBeOnTheScreen());
  expect(mockApi.planChanged).toHaveBeenCalledWith('p2');
  expect(mockApi.replyKaiNotice).not.toHaveBeenCalled();
});
