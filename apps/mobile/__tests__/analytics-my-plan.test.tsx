import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { setClient } from '@/analytics';
import type { Plan, PlanDeck } from '@/api/client';
import DecksScreen from '@/app/(tabs)/decks';
import { api } from '@/auth/boot';
import { clearKaiNotice } from '@/review/kai-notice';

// My plan's analytics (2026-12-14): the tab shown, a deck tapped, "Add your own deck". Set up as decks-tab.test.tsx.
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/auth/boot', () => ({ api: { fetchKaiNotice: jest.fn(), fetchPlan: jest.fn(), savePlanOrder: jest.fn(), removePlanDeck: jest.fn(), startPlan: jest.fn(), fetchPlanStatus: jest.fn() } }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k) };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const deck = (id: string, title: string, over: Partial<PlanDeck> = {}): PlanDeck => ({ id, position: 0, title, titleTranslation: null, kind: 'plan', wordCount: 20, state: 'ready', stages: Array(20).fill(0), started: false, ...over });
const PLAN: Plan = { goalWords: 1000, learnedWords: 0, sentence: '', deckCount: 2, wordsPerDay: 10, decks: [deck('a', 'Food and eating out', { started: true }), { ...deck('b', 'Travel problems', { state: 'skeleton' }), position: 1 }] };

let events: [string, unknown?][] = [];
const ours = () => events.filter(([e]) => e.startsWith('plan_'));
beforeEach(() => {
  jest.clearAllMocks();
  clearKaiNotice();
  events = [];
  setClient({ capture: (event, props) => void events.push([event, props]), identify: () => {}, reset: () => {} });
  mockApi.fetchKaiNotice.mockResolvedValue(null);
  mockApi.fetchPlan.mockResolvedValue(PLAN);
});
afterEach(() => setClient(null));

test('the tab shown, then a tapped deck with its place, kind and state (never its title)', async () => {
  await render(<DecksScreen />);
  await waitFor(() => expect(mockApi.fetchPlan).toHaveBeenCalled());
  await act(async () => {});
  await fireEvent.press(screen.getByRole('button', { name: /Travel problems/ }));
  expect(ours()).toEqual([
    ['plan_tab_opened', { decks: null }], // the first time nothing was read yet
    ['plan_deck_tapped', { deck_id: 'b', position: 1, kind: 'plan', state: 'skeleton', started: false }],
  ]);
  expect(JSON.stringify(events)).not.toContain('Travel');
});

test('"Add your own deck"', async () => {
  await render(<DecksScreen />);
  await act(async () => {});
  await fireEvent.press(screen.getByRole('button', { name: 'Add your own deck' }));
  expect(ours()).toContainEqual(['plan_add_deck_tapped', {}]);
});
