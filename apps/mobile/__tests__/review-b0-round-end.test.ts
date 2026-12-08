import { api } from '@/auth/boot';
import { makeRoundEnd, showRoundEnd } from '@/review/round-end';
import { getRound, record, setRound, swiped, undone } from '@/review/round-store';
import { streakToShow } from '@/review/streak';
import type { RoundItem } from '@/review/types';

// Batch 0 (2026-12-08): the round card waited for two extras from the server (the streak and the words learned) with
// no time limit. On a slow phone network the screen stayed blank. The extras now get a short time; the card comes
// without them after that.
jest.mock('@/auth/boot', () => ({ api: { fetchMemory: jest.fn() } }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn() }));

const asCard = (i: number): RoundItem => ({ kind: 'card', card: { id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false } });
const never = () => new Promise<never>(() => {});

afterEach(() => jest.useRealTimers());

test('the server does not answer: the round card still comes within 2 seconds, with no streak line', async () => {
  jest.useFakeTimers();
  jest.mocked(streakToShow).mockImplementation(never);
  jest.mocked(api.fetchMemory).mockImplementation(never);
  setRound([asCard(1)]);
  record({ key: 'c1', cardId: 'c1', kind: 'new' });
  let end: Awaited<ReturnType<typeof makeRoundEnd>> | undefined;
  void makeRoundEnd().then((e) => (end = e));
  await jest.advanceTimersByTimeAsync(2000);
  expect(end).toMatchObject({ counts: { newWords: 1 }, streakDays: null, big: false });
});

test('Undo while the round card is being made: the card that came back stays, no round card over it', async () => {
  let answer!: (v: never) => void;
  jest.mocked(streakToShow).mockResolvedValue(null);
  jest.mocked(api.fetchMemory).mockReturnValue(new Promise((r) => (answer = r)));
  setRound([asCard(1)]);
  swiped();
  const showing = showRoundEnd();
  undone();
  answer({ byStage: [], new: 0, learning: 1, mastered: 0, gapsInDays: [] } as never);
  await showing;
  expect(getRound()).toMatchObject({ index: 0, phase: 'round' });
});
