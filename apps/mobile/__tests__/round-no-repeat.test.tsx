import { render, screen, within } from '@testing-library/react-native';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { askAhead, dropAhead, takeNext } from '@/practice/stream';
import { appendItems, cameBack, getRound, practiceLater, setRound, startRounds, swiped, undone } from '@/review/round-store';
import { resetReviewRules } from '@/review/rules';
import { resetSaves } from '@/review/saver';
import type { Round, RoundItem } from '@/review/types';

// Hamid, 2026-12-14: "a card came back twice in one round" and "I saw the empty pot during practice".
// Rule 1: a word card never shows twice in one round, except the one intended copy (a first Hard comes back once at
// the end). The server's repeats are taken only when it has truly nothing new.
// Rule 2: during a session the empty pot never shows: a word the learner meets is planted, so it shows the seed at least.
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({
  api: {
    nextRound: jest.fn(),
    swipeCard: jest.fn(),
    undoSwipe: jest.fn(),
    fetchSummary: jest.fn(async () => ({ streakDays: 1 })),
    fetchReviewRules: jest.fn(async () => ({ gotItBackInDays: [3, 3, 7, 14, 30, 30], easyBackInDays: [3, 3, 7, 14, 30, 30] })),
  },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const { api: mockApi } = jest.requireMock('@/auth/boot') as { api: { nextRound: jest.Mock } };
const hidden = { includeHiddenElements: true };
const card = (i: number, over: Partial<ReviewCard> = {}): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false, ...over });
const asCard = (i: number): RoundItem => ({ kind: 'card', card: card(i) });
const cards = (from: number, n: number) => Array.from({ length: n }, (_, i) => asCard(from + i));
const ids = () => getRound().items.map((i) => (i.kind === 'card' ? i.card.id : `check:${i.check.id}`));
const roundOf = (items: RoundItem[], more: Partial<Round> = {}): Round => ({ items, canLearnMore: false, cards: [], canContinue: true, ...more });

beforeEach(() => {
  dropAhead();
  resetSaves();
  resetReviewRules();
  mockApi.nextRound.mockReset();
  setRound([]);
});

describe('a word card shows once in a round', () => {
  test('the next answer leaves out a card already swiped (its save may not be on the server yet)', () => {
    startRounds({ items: cards(1, 3) });
    swiped();
    appendItems({ items: [asCard(1), asCard(4)], canContinue: true });
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4']);
  });

  test('asked ahead with 3 left, answered after more swipes: no swiped card comes again', async () => {
    startRounds({ items: cards(1, 4), canContinue: true });
    swiped(); // 3 left
    mockApi.nextRound.mockResolvedValueOnce(roundOf([asCard(1), asCard(2), asCard(3), asCard(5)]));
    askAhead();
    swiped();
    swiped();
    swiped(); // c2, c3, c4 swiped; their saves may still be running
    expect(await takeNext()).toBe('more');
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4', 'c5']);
  });

  test('an answer with only cards already shown is asked again after the saves', async () => {
    startRounds({ items: cards(1, 2), canContinue: true });
    swiped();
    mockApi.nextRound.mockResolvedValueOnce(roundOf([asCard(1), asCard(2)])).mockResolvedValueOnce(roundOf([asCard(6)]));
    askAhead();
    swiped();
    expect(await takeNext()).toBe('more');
    expect(ids()).toEqual(['c1', 'c2', 'c6']);
  });

  test('truly nothing new: the server may send a word of this round again', async () => {
    startRounds({ items: cards(1, 2), canContinue: true });
    swiped();
    swiped();
    mockApi.nextRound.mockResolvedValueOnce(roundOf([asCard(1)]));
    expect(await takeNext()).toBe('more');
    expect(ids()).toEqual(['c1', 'c2', 'c1']);
  });

  test('Undo of a first Hard takes out its own copy, not the card added after it', () => {
    startRounds({ items: cards(1, 3) });
    swiped(); // c1 Hard
    cameBack(card(1)); // its copy at the end
    appendItems({ items: [asCard(4)], canContinue: true }); // the next answer came after the copy
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c1', 'c4']);
    undone(card(1));
    expect(ids()).toEqual(['c1', 'c2', 'c3', 'c4']);
    expect(getRound().index).toBe(0);
  });

  test('Undo of a first Hard after a practice check was put after the copy: the copy goes, the check stays', () => {
    startRounds({ items: cards(1, 2) });
    swiped(); // c1 Hard
    cameBack(card(1));
    const check: RoundItem = { kind: 'check', card: card(9), check: { id: 'k9', cardId: 'c9', type: 'meaning', word: 'w9', prompt: 'w9', options: ['a', 'b', 'c'], answer: 0, optionsIn: 'native' } };
    practiceLater(check, 'c9');
    undone(card(1));
    expect(ids().filter((id) => id === 'c1')).toHaveLength(1);
    expect(ids()).toContain('check:k9');
  });
});

describe('no empty pot during a session', () => {
  test('the Hard copy of a new word is planted', () => {
    startRounds({ items: [{ kind: 'card', card: card(1, { planted: false, stage: 0 }) }] });
    swiped();
    cameBack({ ...card(1, { planted: false }), stage: 0 });
    const copy = getRound().items[1];
    expect(copy?.kind === 'card' && copy.card.planted).toBe(true);
  });

  test('a new word on the round card shows the seed next to the word and as the picture, never the empty pot', async () => {
    setRound([card(1, { planted: false, stage: 0 })]);
    await render(<RoundScreen />);
    for (const side of [screen.getByTestId('card-front'), screen.getByTestId('card-back', hidden)]) {
      expect(within(side).queryByTestId(/still-empty/, hidden)).toBeNull();
      expect(within(side).getByTestId('card-picture-plant-still-seed', hidden)).toBeTruthy();
      expect(within(side).getByTestId('card-plant-still-seed', hidden)).toBeTruthy();
    }
  });
});
