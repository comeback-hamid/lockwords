import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { Refused } from '@/api/refused';
import KaiNoticeScreen from '@/app/review/kai-notice';
import { api } from '@/auth/boot';
import { clearKaiNotice, getKaiNotice, loadKaiNotice } from '@/review/kai-notice';
import type { KaiNotice } from '@/review/types';

// Round 2, part 7 (docs/v2/round-2.md): Kai notices that the new words are too easy or too hard. Two steps.
let mockCanGoBack = true;
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => mockCanGoBack };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/auth/boot', () => ({ api: { fetchKaiNotice: jest.fn(), answerKaiNotice: jest.fn(), seenKaiNotice: jest.fn(), fetchKaiChat: jest.fn(), setKaiTranslation: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
// Kai's lines come at once in these tests (the chat shows typing dots for about a second before each).
jest.mock('@/new-words/chat', () => ({ ...jest.requireActual('@/new-words/chat'), typingMs: () => 0 }));

const mockApi = jest.mocked(api);
const easy: KaiNotice = {
  id: 'n1',
  kind: 'easy',
  step: 1,
  lines: [{ text: 'I looked at your last 20 words. 👀', translation: 'Miré tus últimas 20 palabras. 👀' }, { text: 'I feel these words are **easy** for you. Is that right?', translation: 'Siento que estas palabras son **fáciles** para ti. ¿Es así?' }],
  options: [{ key: 'yes', text: 'Yes, too easy', translation: 'Sí, demasiado fáciles' }, { key: 'no', text: 'No, they’re fine', translation: 'No, están bien' }],
};
const changed: KaiNotice = { id: 'n2', kind: 'easy', step: 2, lines: [{ text: 'They were still **easy**, so I changed your decks. 💪' }], changed: ['12 decks are harder now', '2 new decks: Negotiation, Small talk at work'] };
const chat = (translationOn: boolean) => ({ messages: [], options: [], translationOn, nativeLanguage: 'es' });
const open = async (notice: KaiNotice | null, translationOn = false) => {
  mockApi.fetchKaiNotice.mockResolvedValue(notice);
  mockApi.fetchKaiChat.mockResolvedValue(chat(translationOn));
  await render(<KaiNoticeScreen />);
};
const said = (text: string) => waitFor(() => expect(screen.getByLabelText(`Kai: ${text}`)).toBeOnTheScreen());

beforeEach(() => {
  jest.clearAllMocks();
  mockCanGoBack = true;
  clearKaiNotice();
  mockApi.seenKaiNotice.mockResolvedValue(undefined);
  mockApi.setKaiTranslation.mockResolvedValue(undefined);
});

describe('step 1: Kai asks', () => {
  test('Kai says the lines in separate bubbles, then the two options show', async () => {
    await open(easy);
    await said('I looked at your last 20 words. 👀');
    await said('I feel these words are easy for you. Is that right?');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Yes, too easy' })).toBeOnTheScreen());
    expect(screen.getByRole('button', { name: 'No, they’re fine' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Message')).toBeOnTheScreen(); // round 4 (B1): the chat has the text box and the mic
    expect(screen.queryByText('Tap an option, or type your own')).toBeNull();
    expect(mockApi.answerKaiNotice).not.toHaveBeenCalled();
  });

  test('the translation switch on: each line shows the learner’s language under it, the options in one language only', async () => {
    await open(easy, true);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sí, demasiado fáciles' })).toBeOnTheScreen());
    expect(screen.queryByRole('button', { name: 'Yes, too easy' })).toBeNull();
    expect(screen.getByText('Miré tus últimas 20 palabras.')).toBeOnTheScreen(); // batch 0 (2026-12-08): the translation line shows no emojis (they are on the line above)
    expect(screen.getByRole('switch', { name: 'Translation, on' })).toBeOnTheScreen();
    // Off: the lines lose their translation and the options are in the language being learned.
    await fireEvent.press(screen.getByRole('switch'));
    expect(screen.getByRole('button', { name: 'Yes, too easy' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Sí, demasiado fáciles' })).toBeNull();
    expect(screen.queryByText('Miré tus últimas 20 palabras.')).toBeNull();
  });

  test('Yes: the answer is the learner’s bubble, the server is told, Kai says it will watch; then nothing is left to tap', async () => {
    mockApi.answerKaiNotice.mockResolvedValue([{ text: 'OK. I’ll watch your next 20 words. If they are still easy, I’ll change your decks to match your level.' }]);
    await open(easy);
    await fireEvent.press(await screen.findByRole('button', { name: 'Yes, too easy' }));
    expect(mockApi.answerKaiNotice).toHaveBeenCalledWith('n1', 'yes', 'Yes, too easy'); // build 12: with the option's text
    expect(screen.getByLabelText('You: Yes, too easy')).toBeOnTheScreen();
    await said('OK. I’ll watch your next 20 words. If they are still easy, I’ll change your decks to match your level.');
    expect(screen.queryByTestId('reply-options')).toBeNull();
    expect(screen.queryByTestId('plan-change-card')).toBeNull(); // step 1 changes nothing
    expect(getKaiNotice()).toBeNull(); // the dot and the line are gone
  });

  test('No: the server is told "no" and Kai says we keep going', async () => {
    mockApi.answerKaiNotice.mockResolvedValue([{ text: 'OK, we keep going.' }]);
    await open(easy);
    await fireEvent.press(await screen.findByRole('button', { name: 'No, they’re fine' }));
    expect(mockApi.answerKaiNotice).toHaveBeenCalledWith('n1', 'no', 'No, they’re fine');
    await said('OK, we keep going.');
  });

  test('two fast taps answer once', async () => {
    let answer!: (lines: { text: string }[]) => void;
    mockApi.answerKaiNotice.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await open(easy);
    const yes = await screen.findByRole('button', { name: 'Yes, too easy' });
    await fireEvent.press(yes);
    await fireEvent.press(yes);
    expect(mockApi.answerKaiNotice).toHaveBeenCalledTimes(1);
    await act(async () => answer([{ text: 'OK.' }]));
  });

  test('the answer cannot be saved: the options are back with Try again, and the notice stays', async () => {
    mockApi.answerKaiNotice.mockRejectedValueOnce(new Error('down')).mockResolvedValue([{ text: 'OK, we keep going.' }]);
    await loadKaiNotice(); // nothing yet
    await open(easy);
    await fireEvent.press(await screen.findByRole('button', { name: 'No, they’re fine' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen());
    expect(screen.queryByLabelText('You: No, they’re fine')).toBeNull();
    expect(screen.getByRole('button', { name: 'No, they’re fine' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await said('OK, we keep going.');
    expect(mockApi.answerKaiNotice).toHaveBeenCalledTimes(2);
  });
});

test('answered before (409, the notice is closed): the chat ends quietly and the notice is gone', async () => {
  mockApi.answerKaiNotice.mockRejectedValue(new Refused(409));
  await open(easy);
  await fireEvent.press(await screen.findByRole('button', { name: 'Yes, too easy' }));
  await waitFor(() => expect(screen.queryByTestId('reply-options')).toBeNull());
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  expect(getKaiNotice()).toBeNull();
});

describe('step 2: Kai changed the plan', () => {
  test('Kai says so with the "What changed" card and "Show my plan"; the server hears that it was seen', async () => {
    await open(changed);
    await said('They were still easy, so I changed your decks. 💪');
    await waitFor(() => expect(screen.getByTestId('plan-change-card')).toBeOnTheScreen());
    expect(screen.getByText('WHAT CHANGED')).toBeOnTheScreen();
    expect(screen.getByText('12 decks are harder now')).toBeOnTheScreen();
    expect(screen.getByText('2 new decks: Negotiation, Small talk at work')).toBeOnTheScreen();
    await waitFor(() => expect(mockApi.seenKaiNotice).toHaveBeenCalledWith('n2'));
    expect(mockApi.seenKaiNotice).toHaveBeenCalledTimes(1);
    expect(mockApi.answerKaiNotice).not.toHaveBeenCalled();
    await waitFor(() => expect(getKaiNotice()).toBeNull());
    await fireEvent.press(screen.getByRole('button', { name: 'Show my plan' }));
    expect(mockRouter.back).toHaveBeenCalled();
    expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/decks');
  });
});

describe('step 2 with the server’s numbers', () => {
  const full: KaiNotice = { ...changed, changedTranslations: ['12 mazos son más difíciles ahora', '2 mazos nuevos: Negotiation, Small talk at work'], planChanged: { state: 'done', added: ['Negotiation', 'Small talk at work'], harder: 12, changed: 0, removed: [] } };

  test('the card is the Kai chat’s own "What changed" card', async () => {
    await open(full);
    await waitFor(() => expect(screen.getByTestId('plan-change-harder')).toBeOnTheScreen());
    expect(screen.getByTestId('plan-change-added')).toBeOnTheScreen();
    expect(screen.getAllByTestId('plan-change-card')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Show my plan' })).toBeOnTheScreen();
  });

  test('without the numbers, the lines are in the learner’s language while the switch is on', async () => {
    await open({ ...full, planChanged: undefined }, true);
    await waitFor(() => expect(screen.getByText('12 mazos son más difíciles ahora')).toBeOnTheScreen());
    expect(screen.queryByText('12 decks are harder now')).toBeNull();
  });
});

describe('the screen', () => {
  test('the X closes it; with nothing behind it, the Decks tab opens', async () => {
    await open(easy);
    await fireEvent.press(await screen.findByRole('button', { name: 'Close' }));
    expect(mockRouter.back).toHaveBeenCalled();
    mockCanGoBack = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/decks');
  });

  test('the notice read by the tab is shown without asking the server again', async () => {
    mockApi.fetchKaiNotice.mockResolvedValue(easy);
    await loadKaiNotice();
    mockApi.fetchKaiNotice.mockClear();
    mockApi.fetchKaiChat.mockResolvedValue(chat(false));
    await render(<KaiNoticeScreen />);
    await said('I looked at your last 20 words. 👀');
    expect(mockApi.fetchKaiNotice).not.toHaveBeenCalled();
  });

  test('no notice any more: the screen closes', async () => {
    await open(null);
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  });

  test('the notice cannot be read: a message and Try again', async () => {
    mockApi.fetchKaiNotice.mockRejectedValueOnce(new Error('down')).mockResolvedValue(easy);
    mockApi.fetchKaiChat.mockResolvedValue(chat(false));
    await render(<KaiNoticeScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
    await said('I looked at your last 20 words. 👀');
  });
});
