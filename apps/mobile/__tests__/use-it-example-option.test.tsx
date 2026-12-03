import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import UseItScreen from '@/app/use-it/[id]';
import { api } from '@/auth/boot';
import { setRound } from '@/review/round-store';

// Round 2, part 3 (docs/v2/round-2.md): an example in Make a sentence is never the card's own example. The tap option
// "Show me an example" used to show the card's example from the phone. It now asks the server, like a typed question,
// so the server's "never the card's example, never one given before" check covers it.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => mockRouter, useLocalSearchParams: () => ({ id: 'c1' }) }));
jest.mock('@/auth/boot', () => ({ api: { useIt: jest.fn(), askAboutWord: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const card: ReviewCard = { id: 'c1', deckId: 'd1', deckTopic: 'Work', word: 'flesh out', translation: 'کامل کردن', example: 'I still need to flesh out my ideas for the dashboard.', exampleTranslation: 'هنوز باید ایده‌هایم را کامل کنم.', stage: 2, canUseIt: true };
const kaiSays = (text: string) => screen.getByLabelText(`Kai: ${text}`);
const tapExample = () => fireEvent.press(screen.getByRole('button', { name: 'Show me an example' }));

beforeEach(() => {
  jest.clearAllMocks();
  setRound([card]);
});

test('“Show me an example” asks the server and shows its answer, never the card’s own example', async () => {
  mockApi.askAboutWord.mockResolvedValue({ lines: ['Let’s **flesh out** the plan before the meeting.'], translations: ['بیا قبل از جلسه برنامه را کامل کنیم.'] });
  await render(<UseItScreen />);
  await tapExample();
  expect(mockApi.askAboutWord).toHaveBeenCalledWith('c1', 'Show me an example', undefined);
  await waitFor(() => expect(kaiSays('Let’s flesh out the plan before the meeting.')).toBeOnTheScreen());
  expect(screen.queryByLabelText(`Kai: ${card.example}`)).toBeNull();
  expect(screen.getByLabelText('You: Show me an example')).toBeOnTheScreen();
});

test('after an example the learner can ask for another one, or skip; each tap asks the server again', async () => {
  mockApi.askAboutWord.mockResolvedValueOnce({ lines: ['Example one.'] }).mockResolvedValueOnce({ lines: ['Example two.'] });
  await render(<UseItScreen />);
  await tapExample();
  await waitFor(() => expect(kaiSays('Example one.')).toBeOnTheScreen());
  expect(screen.getByRole('button', { name: 'Skip this word' })).toBeOnTheScreen();
  await tapExample();
  await waitFor(() => expect(kaiSays('Example two.')).toBeOnTheScreen());
  expect(mockApi.askAboutWord).toHaveBeenCalledTimes(2);
  expect(mockApi.useIt).not.toHaveBeenCalled(); // an ask for an example is never checked as the learner's sentence
});

test('the server cannot answer: Kai says so, the card’s example is not used instead, and the options come back', async () => {
  mockApi.askAboutWord.mockRejectedValue(new Error('502'));
  await render(<UseItScreen />);
  await tapExample();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Show me an example' })).toBeOnTheScreen());
  expect(screen.queryByLabelText(`Kai: ${card.example}`)).toBeNull();
  expect(screen.getByRole('button', { name: 'Skip this word' })).toBeOnTheScreen();
});

test('after an example a typed sentence is still checked as a sentence', async () => {
  mockApi.askAboutWord.mockResolvedValue({ lines: ['Example one.'] });
  mockApi.useIt.mockResolvedValue({ good: false, lines: ['Almost!'], movedUp: false, stage: 2, followUp: null });
  await render(<UseItScreen />);
  await tapExample();
  await waitFor(() => expect(kaiSays('Example one.')).toBeOnTheScreen());
  await fireEvent.changeText(screen.getByLabelText('Message'), 'I flesh out my plan.');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(kaiSays('Almost!')).toBeOnTheScreen());
  expect(mockApi.useIt).toHaveBeenCalledWith('c1', 'I flesh out my plan.');
});
