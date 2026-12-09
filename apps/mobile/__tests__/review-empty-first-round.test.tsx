import { api } from '@/auth/boot';
import { startFirstRound, takeTutorial } from '@/review/first-round';
import { markIntroDone } from '@/review/intro';
import { getRound, setRound } from '@/review/round-store';

// Hamid, TestFlight build 16 (2026-12-09): "Let's practice your first deck" opened an empty screen: the progress
// bar, the flame and the speaker, no card and no way on. The server had answered with a round of no items (the
// learner's own round of today was done already). An empty first round is never opened full screen: onboarding opens
// the Review tab, which loads what there is and says what is true.
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({ api: { fetchRoundItems: jest.fn(), fetchSummary: jest.fn(), swipeCard: jest.fn(), undoSwipe: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => false), markIntroDone: jest.fn(async () => {}) }));

const mockApi = jest.mocked(api);

beforeEach(() => {
  jest.clearAllMocks();
  takeTutorial();
  setRound([]);
});

test('the first round came back with no items: it is not opened, and the one-time first round is over', async () => {
  mockApi.fetchRoundItems.mockResolvedValue({ items: [], canLearnMore: false, canContinue: true, cards: [] } as never);
  // false = onboarding opens the Review tab instead of the full-screen round.
  expect(await startFirstRound()).toBe(false);
  expect(takeTutorial()).toBe(false);
  // The learner swiped before (that is why nothing is left): the Review tab may keep and reopen its rounds.
  expect(markIntroDone).toHaveBeenCalled();
});

test('a first round with items opens as before, with its tutorial', async () => {
  const card = { id: 'c1', deckId: 'd1', deckTopic: 'Deck 1', word: 'word', translation: 't', example: 'e', exampleTranslation: 'et', stage: 0, canUseIt: true };
  mockApi.fetchRoundItems.mockResolvedValue({ items: [{ kind: 'card', card }], canLearnMore: false, canContinue: true, cards: [card] } as never);
  expect(await startFirstRound()).toBe(true);
  expect(getRound().items).toHaveLength(1);
  expect(takeTutorial()).toBe(true);
  expect(markIntroDone).not.toHaveBeenCalled();
});
