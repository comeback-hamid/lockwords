import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import type { ReviewCard } from '@/api/client';
import ReviewScreen from '@/app/(tabs)/review';
import { api } from '@/auth/boot';
import { SECURE_KEYS } from '@/auth/session-storage';
import { filmAt, gardenFilm, GardenPlay, LOOPS_MAX, PLANTING, setGardenPlayLive, WATERING, WATERING_HOLD_MS, WATERING_SPEED } from '@/garden/garden-play';
import { CHIPS_MAX, EndCard as BareEndCard } from '@/practice/end-cards';
import type { EndWord } from '@/practice/end-words';
import { loadMoreMinutes, MORE_MINUTES_KEY } from '@/practice/more-minutes';
import { goalSeconds, moreSession, practiceRun, practiceState, resetPractice, setPracticeMinutes, setSessionSecondsForTests } from '@/practice/session';
import { DayTotals } from '@/review/day-counts';
import { getRound, record, setOpenInTab, setRound, type SessionEnd } from '@/review/round-store';
import type { Round } from '@/review/types';
import * as KeyStore from '@/platform/key-store';

// The end of a practice (Hamid, 2026-12-14; Figma r8NCAP58oDg6gIE0vaaFjl E1 to E4): the planted card, the watered card
// with the watering film, the practice more page with "How much time do you have?", and "See you tomorrow!".
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/auth/boot', () => ({
  api: { fetchRoundItems: jest.fn(), fetchReviewHome: jest.fn(), nextRound: jest.fn(), fetchKaiNotice: jest.fn(), closeWidgetCard: jest.fn(), swipeCard: jest.fn(), answerCheck: jest.fn(), undoSwipe: jest.fn(), fetchMemory: jest.fn(), fetchSummary: jest.fn(), fetchProfile: jest.fn(), savePracticeTime: jest.fn() },
}));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/platform/key-store', () => {
  const kept = new Map<string, string>();
  return { getItemAsync: async (k: string) => kept.get(k) ?? null, setItemAsync: async (k: string, v: string) => void kept.set(k, v), deleteItemAsync: async (k: string) => void kept.delete(k), mockClear: () => kept.clear() };
});
jest.mock('@/widgets/sync', () => ({ syncWidget: jest.fn(async () => {}), useWidgetUrl: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/kai/kai', () => {
  const { View } = jest.requireActual('react-native');
  return { Kai: ({ state = 'idle' }: { state?: string }) => <View testID={`kai-${state}`} />, kaiSizeFor: (n: number) => n };
});

const mockApi = jest.mocked(api);
const hidden = { includeHiddenElements: true };
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 50))));
const word = (i: number, stage = 0): EndWord => ({ id: `c${i}`, word: `word${i}`, before: { stage, planted: stage > 0 }, after: { stage, planted: true }, event: null });
const words = (n: number, stage = 0) => Array.from({ length: n }, (_, i) => word(i + 1, stage));
const end = (over: Partial<SessionEnd>): SessionEnd => ({ minutes: 2, extra: false, streakDays: 3, streakFrom: null, planted: [], watered: [], card: 1, celebrated: true, stamp: 's1', ...over });
// The card as it stands in the round screen: under the app's gesture root.
const EndCard = (props: Parameters<typeof BareEndCard>[0]) => (
  <GestureHandlerRootView>
    <BareEndCard {...props} />
  </GestureHandlerRootView>
);
const reduceMotion = (on: boolean) => jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(on);

beforeEach(() => {
  jest.clearAllMocks();
  (KeyStore as unknown as { mockClear(): void }).mockClear();
  setGardenPlayLive(false);
  reduceMotion(false);
});
afterEach(() => jest.restoreAllMocks());

describe('the planted card (Figma E1)', () => {
  test('one word: "You planted 1 new word", the line under it, one chip with its seed, from the top of the card', async () => {
    await render(<EndCard end={end({ planted: words(1) })} onNext={() => {}} />);
    expect(screen.getByRole('header', { name: 'You planted 1 new word' })).toBeOnTheScreen();
    expect(screen.getByText('You learned 1 new word today.')).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^end-word-/)).toHaveLength(1);
    expect(screen.getByTestId('end-plant-c1-still-seed', hidden)).toBeTruthy();
    expect(screen.getByText('word1')).toBeOnTheScreen();
    expect(screen.queryByTestId('end-more')).toBeNull();
    // The content starts at the top: one word no longer sits in the middle of a tall empty card.
    expect(StyleSheet.flatten(screen.getByTestId('end-words').props.style)).toMatchObject({ flex: 1, justifyContent: 'flex-start' });
  });
  test('8 words: 8 chips side by side that wrap, each with the word’s small plant inside the chip', async () => {
    await render(<EndCard end={end({ planted: words(8) })} onNext={() => {}} />);
    expect(screen.getByRole('header', { name: 'You planted 8 new words' })).toBeOnTheScreen();
    expect(screen.getByText('You learned 8 new words today.')).toBeOnTheScreen();
    const chips = screen.getAllByTestId(/^end-word-/);
    expect(chips).toHaveLength(8);
    expect(StyleSheet.flatten(chips[0]!.props.style)).toMatchObject({ flexDirection: 'row' });
    expect(chips[0]).toContainElement(screen.getByTestId('end-plant-c1', hidden));
    expect(chips[0]).toContainElement(screen.getByText('word1'));
    expect(screen.queryByTestId('end-more')).toBeNull();
  });
  // Hamid, 2026-12-14: "show just about 8 words, and for the rest say '+10 words'" (was 12 words, PR #386).
  test('30 words: 8 chips, then one chip "+22 more"; the title still says 30', async () => {
    await render(<EndCard end={end({ planted: words(30) })} onNext={() => {}} />);
    expect(screen.getByRole('header', { name: 'You planted 30 new words' })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^end-word-/)).toHaveLength(CHIPS_MAX);
    expect(CHIPS_MAX).toBe(8);
    expect(screen.getByText('word8')).toBeOnTheScreen();
    expect(screen.queryByText('word9')).toBeNull();
    expect(screen.getByTestId('end-more')).toHaveTextContent('+22 more');
  });
  test('exactly 8 words: all 8, no "+N more"', async () => {
    await render(<EndCard end={end({ planted: words(8) })} onNext={() => {}} />);
    expect(screen.getAllByTestId(/^end-word-/)).toHaveLength(8);
    expect(screen.queryByTestId('end-more')).toBeNull();
  });
  test('the big picture is the planting film; it rests on the seed in Jest and with Reduce Motion, and plays otherwise', async () => {
    const first = await render(<EndCard end={end({ planted: words(2) })} onNext={() => {}} />);
    expect(screen.getByTestId('end-big-planted-still-seed', hidden)).toBeTruthy();
    await first.unmount();
    setGardenPlayLive(true);
    const second = await render(<EndCard end={end({ planted: words(2) })} onNext={() => {}} />);
    expect(screen.getByTestId('end-big-planted-playing', hidden)).toBeTruthy();
    await second.unmount();
    reduceMotion(true);
    await render(<EndCard end={end({ planted: words(2) })} onNext={() => {}} />);
    await waitFor(() => expect(screen.getByTestId('end-big-planted-still-seed', hidden)).toBeTruthy());
  });
  test('a tap goes on', async () => {
    const onNext = jest.fn();
    await render(<EndCard end={end({ planted: words(1) })} onNext={onNext} />);
    await fireEvent.press(screen.getByTestId('end-card'));
    expect(onNext).toHaveBeenCalled();
  });
});

describe('the watered card (Figma E2)', () => {
  const mixed = [word(1, 1), word(2, 2), word(3, 4)];
  test('"You watered N words", the line about the right time, and each chip with that word’s own stage', async () => {
    await render(<EndCard end={end({ watered: mixed })} onNext={() => {}} />);
    expect(screen.getByRole('header', { name: 'You watered 3 words' })).toBeOnTheScreen();
    expect(screen.getByText('You reviewed them at the right time, before you forgot them.')).toBeOnTheScreen();
    expect(screen.getByTestId('end-plant-c1-still-sprout', hidden)).toBeTruthy();
    expect(screen.getByTestId('end-plant-c2-still-young', hidden)).toBeTruthy();
    expect(screen.getByTestId('end-plant-c3-still-flower', hidden)).toBeTruthy();
  });
  test('one word: "it", not "them"', async () => {
    await render(<EndCard end={end({ watered: [word(1, 1)] })} onNext={() => {}} />);
    expect(screen.getByRole('header', { name: 'You watered 1 word' })).toBeOnTheScreen();
    expect(screen.getByText('You reviewed it at the right time, before you forgot it.')).toBeOnTheScreen();
  });
  test('30 words: 8 chips and "+22 more"', async () => {
    await render(<EndCard end={end({ watered: words(30, 2) })} onNext={() => {}} />);
    expect(screen.getAllByTestId(/^end-word-/)).toHaveLength(8);
    expect(screen.getByTestId('end-more')).toHaveTextContent('+22 more');
  });
  test('the big picture is the watering film: the flower, still, in Jest and with Reduce Motion; no watering can', async () => {
    const first = await render(<EndCard end={end({ watered: mixed })} onNext={() => {}} />);
    expect(screen.getByTestId('end-big-watered-still-flower', hidden)).toBeTruthy();
    expect(screen.queryByTestId(/can/, hidden)).toBeNull();
    await first.unmount();
    setGardenPlayLive(true);
    reduceMotion(true);
    await render(<EndCard end={end({ watered: mixed })} onNext={() => {}} />);
    await waitFor(() => expect(screen.getByTestId('end-big-watered-still-flower', hidden)).toBeTruthy());
  });
});

// Hamid, 2026-12-14: "Never let the words overflow." The card measures the room under its line and each chip
// (a hidden copy, `end-measure-*`), then shows only the words that fit with the "+N more" chip: about 8 on a big
// phone, fewer on a small one (iPhone SE). Chips here are 100 wide and 36 tall, the "+N more" chip 80.
describe('the words fit the card (measured)', () => {
  const layout = (width: number, height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height } } });
  const measure = async (area: { width: number; height: number }) => {
    await act(async () => {
      fireEvent(screen.getByTestId('end-list', hidden), 'layout', layout(area.width, area.height));
      for (const m of screen.getAllByTestId(/^end-measure-c/, hidden)) fireEvent(m, 'layout', layout(100, 36));
      const more = screen.queryByTestId('end-measure-more', hidden);
      if (more) fireEvent(more, 'layout', layout(80, 36));
    });
  };
  const big = { width: 340, height: 220 }; // 5 rows of 3 chips
  const small = { width: 280, height: 80 }; // iPhone SE: 2 rows of 2 chips
  test.each([
    [3, big, 3, null],
    [8, big, 8, null],
    [9, big, 8, '+1 more'],
    [20, big, 8, '+12 more'],
    [3, small, 3, null],
    [8, small, 3, '+5 more'],
    [9, small, 3, '+6 more'],
    [20, small, 3, '+17 more'],
  ] as const)('%i words, %o: %i chips and %s', async (n, area, shown, more) => {
    await render(<EndCard end={end({ planted: words(n) })} onNext={() => {}} />);
    await measure(area);
    expect(screen.getAllByTestId(/^end-word-/)).toHaveLength(shown);
    if (more) expect(screen.getByTestId('end-more')).toHaveTextContent(more);
    else expect(screen.queryByTestId('end-more')).toBeNull();
  });
  test('the watered card fits the same way', async () => {
    await render(<EndCard end={end({ watered: words(20, 2) })} onNext={() => {}} />);
    await measure(small);
    expect(screen.getAllByTestId(/^end-word-/)).toHaveLength(3);
    expect(screen.getByTestId('end-more')).toHaveTextContent('+17 more');
  });
  test('the list never scrolls and cuts what is outside it (no overflow)', async () => {
    await render(<EndCard end={end({ planted: words(20) })} onNext={() => {}} />);
    expect(StyleSheet.flatten(screen.getByTestId('end-list', hidden).props.style)).toMatchObject({ overflow: 'hidden' });
  });
  test('the hidden copy is not read by screen readers', async () => {
    await render(<EndCard end={end({ planted: words(20) })} onNext={() => {}} />);
    expect(screen.queryAllByTestId(/^end-measure-/)).toHaveLength(0);
    expect(screen.getAllByTestId(/^end-measure-/, hidden).length).toBeGreaterThan(0);
  });
});

describe('the watering film (garden-play.tsx)', () => {
  const film = gardenFilm(WATERING, WATERING_SPEED, WATERING_HOLD_MS);
  test('water the seed once, then grow seed → sprout → young → bud → flower: each clip starts where the one before it ended', () => {
    expect(film.parts.map((p) => p.clip.id)).toEqual(['water-seed', 'grow-seed-sprout', 'grow-sprout-young', 'grow-young-bud', 'grow-bud-flower']);
    expect(film.parts[0]!.clip.source).toBe('seed');
    for (let i = 1; i < film.parts.length; i++) expect(film.parts[i]!.clip.source).toBe(film.parts[i - 1]!.clip.target);
    expect(film.parts.filter((p) => p.clip.action === 'water')).toHaveLength(1);
  });
  test('it ends on the flower, not on the full bloom', () => {
    expect(film.rest).toBe('flower');
    expect(film.parts.some((p) => p.clip.target === 'bloom')).toBe(false);
  });
  test('1.5x: the clips’ 7.85 s play in about 5.2 s; then 0.9 s on the flower; then it starts again', () => {
    expect(film.clipMs).toBe(1450 + 4 * 1600);
    expect(film.playMs).toBeCloseTo(7850 / 1.5, 5);
    expect(film.cycleMs).toBeCloseTo(7850 / 1.5 + 900, 5);
    expect(filmAt(film, 0, true)).toEqual({ id: 'water-seed', frame: 0 });
    expect(filmAt(film, 500, true)?.id).toBe('water-seed');
    expect(filmAt(film, 1450 / 1.5 + 10, true)?.id).toBe('grow-seed-sprout');
    expect(filmAt(film, film.playMs - 10, true)?.id).toBe('grow-bud-flower');
    // The hold: the last clip's last frame stays.
    expect(filmAt(film, film.playMs + 450, true)).toEqual({ id: 'grow-bud-flower', frame: 96 });
    expect(filmAt(film, film.cycleMs - 1, true)).toEqual({ id: 'grow-bud-flower', frame: 96 });
    // The loop.
    expect(filmAt(film, film.cycleMs + 10, true)?.id).toBe('water-seed');
  });
  test('a clip the garden does not have is left out; no clip at all rests on the seed', () => {
    expect(gardenFilm(['water-seed', 'no-such-clip']).parts).toHaveLength(1);
    expect(gardenFilm([]).rest).toBe('seed');
  });
  test('played once (the small picture): it rests on the flower when the film is over', async () => {
    jest.useFakeTimers();
    try {
      setGardenPlayLive(true);
      await render(<GardenPlay testID="g" clips={WATERING} speed={WATERING_SPEED} />);
      expect(screen.getByTestId('g-playing', hidden)).toBeTruthy();
      await act(async () => void jest.advanceTimersByTime(film.playMs + 200));
      expect(screen.getByTestId('g-still-flower', hidden)).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
  test('a loop left open rests on the flower after a while (a card behind another tab does not draw for ever)', async () => {
    jest.useFakeTimers();
    try {
      setGardenPlayLive(true);
      await render(<GardenPlay testID="g" clips={WATERING} speed={WATERING_SPEED} holdMs={WATERING_HOLD_MS} loop />);
      await act(async () => void jest.advanceTimersByTime(film.cycleMs * 3));
      expect(screen.getByTestId('g-playing', hidden)).toBeTruthy();
      await act(async () => void jest.advanceTimersByTime(film.cycleMs * LOOPS_MAX));
      expect(screen.getByTestId('g-still-flower', hidden)).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  }, 60_000);
  test('the planting film ends on the seed (never the empty pot)', () => {
    expect(gardenFilm(PLANTING).rest).toBe('seed');
  });
});

describe('the day’s numbers on "See you tomorrow!" (Figma E4)', () => {
  test('two small numbers (32 pt), "words planted" over a seed in the pot, "words watered" over the flower', async () => {
    await render(<DayTotals planted={12} watered={16} />);
    expect(screen.getByTestId('day-planted-count')).toHaveTextContent('12');
    expect(screen.getByTestId('day-watered-count')).toHaveTextContent('16');
    expect(StyleSheet.flatten(screen.getByTestId('day-planted-count').props.style)).toMatchObject({ fontSize: 32 });
    expect(StyleSheet.flatten(screen.getByTestId('day-watered-count').props.style)).toMatchObject({ fontSize: 32 });
    expect(screen.getByTestId('day-planted-label')).toHaveTextContent('words planted');
    expect(screen.getByTestId('day-watered-label')).toHaveTextContent('words watered');
    // Build 25 showed the empty pot for planted.
    expect(screen.getByTestId('day-seed-still-seed', hidden)).toBeTruthy();
    expect(screen.queryByTestId(/still-empty/, hidden)).toBeNull();
    expect(screen.getByTestId('day-water-still-flower', hidden)).toBeTruthy();
    expect(screen.getByLabelText('12 words planted. 16 words watered')).toBeOnTheScreen();
  });
  test('one word: "word planted"; a side with nothing is left out; nothing at all draws nothing', async () => {
    const one = await render(<DayTotals planted={1} watered={0} />);
    expect(screen.getByTestId('day-planted-label')).toHaveTextContent('word planted');
    expect(screen.queryByTestId('day-watered')).toBeNull();
    await one.unmount();
    await render(<DayTotals planted={0} watered={0} />);
    expect(screen.queryByTestId('day-counts')).toBeNull();
  });
  test('both small pictures play once, then rest: the seed and the flower', async () => {
    jest.useFakeTimers();
    try {
      setGardenPlayLive(true);
      await render(<DayTotals planted={3} watered={5} />);
      expect(screen.getByTestId('day-seed-playing', hidden)).toBeTruthy();
      expect(screen.getByTestId('day-water-playing', hidden)).toBeTruthy();
      await act(async () => void jest.advanceTimersByTime(1500));
      expect(screen.getByTestId('day-seed-still-seed', hidden)).toBeTruthy();
      await act(async () => void jest.advanceTimersByTime(6000));
      expect(screen.getByTestId('day-water-still-flower', hidden)).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
  test('Reduce Motion: both stand still at once', async () => {
    setGardenPlayLive(true);
    reduceMotion(true);
    await render(<DayTotals planted={3} watered={5} />);
    await waitFor(() => expect(screen.getByTestId('day-seed-still-seed', hidden)).toBeTruthy());
    expect(screen.getByTestId('day-water-still-flower', hidden)).toBeTruthy();
  });
});

describe('the practice more page and the done page (Figma E3, E4)', () => {
  let next = 0;
  const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Numbers', word: `w${i}`, translation: 't', example: 'e', exampleTranslation: 'et', stage: 1, planted: true, canUseIt: true });
  const round = (n: number): Round => {
    const cards = Array.from({ length: n }, () => card(next++));
    return { items: cards.map((c) => ({ kind: 'card' as const, card: c })), canLearnMore: false, cards, canContinue: true };
  };
  const gotIt = async () => fireEvent.press(await screen.findByRole('button', { name: 'Got it' }));
  // The day's first goal, then through the end cards to the practice more page.
  async function toMorePage() {
    await screen.findByRole('button', { name: 'Got it' });
    await act(() => setSessionSecondsForTests(600));
    await gotIt();
    for (let i = 0; i < 4 && getRound().phase === 'end'; i++) {
      await fireEvent.press(await screen.findByTestId('end-card', {}, { timeout: 3000 }));
      await settle();
    }
    await screen.findByText('How much time do you have?');
  }
  const selected = (n: number) => screen.getByTestId(`more-choice-${n}`).props.accessibilityState?.selected;

  beforeEach(() => {
    next = 0;
    resetPractice();
    setPracticeMinutes(2);
    setRound([]);
    setOpenInTab(false);
    mockApi.fetchRoundItems.mockResolvedValue(round(8) as never);
    mockApi.nextRound.mockResolvedValue({ ...round(0), canContinue: false } as never);
    mockApi.fetchReviewHome.mockResolvedValue({ newCount: 0, dueCount: 8, widgetCardOpen: false } as never);
    mockApi.fetchKaiNotice.mockResolvedValue(null as never);
    mockApi.fetchSummary.mockResolvedValue({ streakDays: 2, goalReached: true, goalMinutes: 2, practiceSeconds: 0, today: { planted: 12, watered: 16 } } as never);
    mockApi.fetchProfile.mockResolvedValue({ name: 'Maya' } as never);
    mockApi.swipeCard.mockImplementation(async (id: string) => ({ id, stage: 1, planted: true, known: false, hard: false, backInDays: 1, again: false }) as never);
    mockApi.savePracticeTime.mockResolvedValue(undefined as never);
  });

  test('"Great work, Maya!", the button, "How much time do you have?" with 2 · 4 · 6 (Hamid, 2026-12-23; before: 2 · 3 · 4); it starts on 4; "I’m done for today" stays', async () => {
    await render(<ReviewScreen />);
    await toMorePage();
    expect(await screen.findByRole('header', { name: 'Great work, Maya!' })).toBeOnTheScreen();
    expect(screen.getByText('Want to keep going?')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Practice for 4 more minutes' })).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^more-choice-/).map((c) => c.props.accessibilityLabel)).toEqual(['2 minutes', '4 minutes', '6 minutes']);
    expect(screen.getByText('2 min')).toBeOnTheScreen();
    expect(screen.getByText('4 min')).toBeOnTheScreen();
    expect(screen.getByText('6 min')).toBeOnTheScreen();
    expect([selected(2), selected(4), selected(6)]).toEqual([false, true, false]);
    expect(screen.getByRole('button', { name: 'I’m done for today' })).toBeOnTheScreen();
    expect(screen.queryByText(/planted|watered/)).toBeNull(); // no counts on this page
  });

  test('no name on the server: "Great work!"', async () => {
    mockApi.fetchProfile.mockRejectedValue(new Error('offline'));
    await render(<ReviewScreen />);
    await toMorePage();
    expect(screen.getByRole('header', { name: 'Great work!' })).toBeOnTheScreen();
  });

  test('a tap on a choice changes the button’s number, and the phone remembers it for next time', async () => {
    const first = await render(<ReviewScreen />);
    await toMorePage();
    await fireEvent.press(screen.getByTestId('more-choice-6'));
    expect(screen.getByRole('button', { name: 'Practice for 6 more minutes' })).toBeOnTheScreen();
    expect([selected(2), selected(4), selected(6)]).toEqual([false, false, true]);
    await settle();
    expect(await KeyStore.getItemAsync(MORE_MINUTES_KEY)).toBe('6');
    expect(await loadMoreMinutes()).toBe(6);
    // The page shown again (the app came back to the tab): it starts on the last pick.
    await first.unmount();
    setOpenInTab(false);
    await render(<ReviewScreen />);
    expect(await screen.findByRole('button', { name: 'Practice for 6 more minutes' })).toBeOnTheScreen();
    expect(selected(6)).toBe(true);
  });

  test('the pick is this session’s length only: the clock’s goal is 6 minutes, the daily minimum stays 2, and its end card says "6 more minutes"', async () => {
    await render(<ReviewScreen />);
    await toMorePage();
    await fireEvent.press(screen.getByTestId('more-choice-6'));
    await fireEvent.press(screen.getByRole('button', { name: 'Practice for 6 more minutes' }));
    await screen.findByRole('button', { name: 'Got it' });
    expect(practiceState()).toMatchObject({ stage: 'play', extra: true, minutes: 2, extraMinutes: 6 });
    expect(goalSeconds()).toBe(360);
    expect(screen.getByLabelText('0 of 6 minutes')).toBeOnTheScreen();
    // 3 minutes are not the goal of this session; 6 are.
    await act(() => setSessionSecondsForTests(200));
    await gotIt();
    await settle();
    expect(getRound().phase).toBe('round');
    await act(() => setSessionSecondsForTests(360));
    await gotIt();
    expect(await screen.findByRole('header', { name: 'You did 6 more minutes!' }, { timeout: 3000 })).toBeOnTheScreen();
    expect(practiceState().minutes).toBe(2);
  });

  test('a pick of 2: "Practice for 2 more minutes", a session of 2 minutes', async () => {
    await render(<ReviewScreen />);
    await toMorePage();
    await fireEvent.press(screen.getByTestId('more-choice-2'));
    await fireEvent.press(screen.getByRole('button', { name: 'Practice for 2 more minutes' }));
    await screen.findByRole('button', { name: 'Got it' });
    expect(goalSeconds()).toBe(120);
  });

  test('a value on the phone that is not a choice (3, picked before 2026-12-23): 4', async () => {
    for (const old of ['9', '3']) {
      await KeyStore.setItemAsync(MORE_MINUTES_KEY, old);
      expect(await loadMoreMinutes()).toBe(4);
    }
  });

  test('the key is forgotten with the account and on a fresh install (SECURE_KEYS)', () => {
    expect(SECURE_KEYS).toContain(MORE_MINUTES_KEY);
  });

  test('"See you tomorrow!": Kai awake and happy, the small numbers, and "Practice more" starts a session of the last pick', async () => {
    await KeyStore.setItemAsync(MORE_MINUTES_KEY, '6');
    await render(<ReviewScreen />);
    await toMorePage();
    await fireEvent.press(screen.getByRole('button', { name: 'I’m done for today' }));
    expect(await screen.findByRole('header', { name: 'See you tomorrow!' })).toBeOnTheScreen();
    expect(screen.getByTestId('kai-greeting')).toBeOnTheScreen();
    expect(screen.queryByTestId('kai-goodnight')).toBeNull();
    expect(await screen.findByTestId('day-planted-count')).toHaveTextContent('12');
    expect(screen.getByTestId('day-watered-count')).toHaveTextContent('16');
    expect(screen.getByTestId('day-seed-still-seed', hidden)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Practice more' }));
    await screen.findByRole('button', { name: 'Got it' });
    expect(practiceState()).toMatchObject({ stage: 'play', extra: true, minutes: 2, extraMinutes: 6 });
  });
});

describe('the practice state', () => {
  beforeEach(() => {
    resetPractice();
    setRound([]);
  });
  test('a practice more session with no pick is as long as the daily minimum', () => {
    setPracticeMinutes(2);
    moreSession();
    expect(goalSeconds()).toBe(120);
    moreSession(3);
    expect(goalSeconds()).toBe(180);
    expect(practiceState().minutes).toBe(2);
  });
  test('a new review day (04:00): yesterday’s answers are not in today’s session', () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 13, 22, 0), doNotFake: ['setImmediate'] });
    try {
      resetPractice();
      record({ key: 'c1', cardId: 'c1', kind: 'new', word: 'two' });
      expect(getRound().log).toHaveLength(1);
      jest.setSystemTime(new Date(2026, 11, 14, 9, 0));
      practiceRun(true); // the app comes to the front the next morning
      practiceRun(false);
      expect(getRound().log).toEqual([]);
      expect(practiceState()).toMatchObject({ dayMs: 0, stage: 'play', extra: false, extraMinutes: null });
    } finally {
      jest.useRealTimers();
    }
  });
});
