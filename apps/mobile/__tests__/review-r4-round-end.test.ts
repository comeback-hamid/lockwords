import { api } from '@/auth/boot';
import { makeRoundEnd } from '@/review/round-end';
import { record, setRound, startRounds } from '@/review/round-store';
import { streakToShow } from '@/review/streak';
import type { RoundItem } from '@/review/types';

// Round 4, A2 and A3: the round card's numbers, what it offers next, the streak line and the celebration.
jest.mock('@/auth/boot', () => ({ api: { fetchMemory: jest.fn() } }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn() }));

const card = (i: number, stage = 1) => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage, canUseIt: false });
const asCard = (i: number): RoundItem => ({ kind: 'card', card: card(i) });
const memory = (learned: number) => ({ byStage: [], new: 0, learning: learned, mastered: 0, gapsInDays: [] });

beforeEach(() => {
  jest.mocked(streakToShow).mockResolvedValue({ days: 4, firstToday: false });
  jest.mocked(api.fetchMemory).mockResolvedValue(memory(30));
});

test('counts what this round did; more rounds wait: swipe on', async () => {
  startRounds({ items: Array.from({ length: 20 }, (_, i) => asCard(i)), canContinue: false });
  record({ key: 'c0', cardId: 'c0', kind: 'new' });
  record({ key: 'c1', cardId: 'c1', kind: 'review' });
  record({ key: 'check:p', cardId: 'c5', kind: 'practice', right: true });
  const end = await makeRoundEnd();
  expect(end).toMatchObject({ counts: { newWords: 1, reviewed: 1, practiceRight: 1, practiceTotal: 1 }, kind: 'more', streakDays: 4, big: false, practiceLine: false, celebrated: false });
});

test('the first round card of the day is a big celebration; a streak milestone shows big', async () => {
  jest.mocked(streakToShow).mockResolvedValue({ days: 7, firstToday: true });
  setRound([asCard(1)]);
  expect(await makeRoundEnd()).toMatchObject({ big: true, bigStreak: true, streakDays: 7 });
});

test('50 words learned in this round: a big celebration', async () => {
  jest.mocked(api.fetchMemory).mockResolvedValue(memory(51));
  setRound([asCard(1), asCard(2)]);
  record({ key: 'c1', cardId: 'c1', kind: 'new' });
  record({ key: 'c2', cardId: 'c2', kind: 'new' });
  expect((await makeRoundEnd()).big).toBe(true);
});

test('today’s new words are used up and practice goes on: the round card says so', async () => {
  startRounds({ items: [asCard(1)], canContinue: true, newWordsDone: true });
  record({ key: 'c1', cardId: 'c1', kind: 'new' });
  expect(await makeRoundEnd()).toMatchObject({ kind: 'more', practiceLine: true });
});

test('nothing more today: the next words are being made, or all done', async () => {
  startRounds({ items: [asCard(1)], canContinue: false, wordsMaking: true });
  expect((await makeRoundEnd()).kind).toBe('soon');
  startRounds({ items: [asCard(1)], canContinue: false });
  expect((await makeRoundEnd()).kind).toBe('allDone');
});

test('no connection: the card still shows, with no streak line and the normal confetti', async () => {
  jest.mocked(streakToShow).mockResolvedValue(null);
  jest.mocked(api.fetchMemory).mockRejectedValue(new Error('down'));
  setRound([asCard(1)]);
  expect(await makeRoundEnd()).toMatchObject({ streakDays: null, big: false });
});
