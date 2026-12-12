import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { useReducedMotion } from 'react-native-reanimated';

import type { ReviewCard } from '@/api/client';
import RoundScreen from '@/app/review/round';
import { api } from '@/auth/boot';
import { setFeelOn } from '@/feel';
import { resetFeel } from '@/feel/setting';
import { play, prepareSounds } from '@/feel/sounds';
import { burstPoint, CONFETTI_MS, makePieces } from '@/review/confetti';
import { getRound, setPhase, setRound, type SessionEnd } from '@/review/round-store';
import { resetSaves } from '@/review/saver';
import type { QuickCheck, RoundItem } from '@/review/types';
import { confettiColors } from '@/theme/theme';

// Round 5, parts B and C (docs/v2/round-5.md): gentle taps and short sounds in Review, confetti over the whole screen
// on a right quick-check answer, and the play button on every quick check.
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/auth/boot', () => ({ api: { swipeCard: jest.fn(), undoSwipe: jest.fn(), answerCheck: jest.fn(), fetchReviewRules: jest.fn() } }));
jest.mock('@/review/intro', () => ({ isIntroDone: jest.fn(async () => true), markIntroDone: jest.fn(async () => {}) }));
jest.mock('@/review/streak', () => ({ streakToShow: jest.fn(async () => null) }));
jest.mock('@/feel/sounds', () => ({ play: jest.fn(), prepareSounds: jest.fn() }));
jest.mock('@/platform/key-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, useReducedMotion: jest.fn(() => false) };
});
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const impact = jest.mocked(Haptics.impactAsync);
const notice = jest.mocked(Haptics.notificationAsync);
const sound = jest.mocked(play);
const card = (i: number): ReviewCard => ({ id: `c${i}`, deckId: 'd1', deckTopic: 'Food', word: `w${i}`, translation: `t${i}`, example: 'e', exampleTranslation: 'et', stage: 1, canUseIt: false, voiceUrl: null } as ReviewCard);
const asCard = (i: number): RoundItem => ({ kind: 'card', card: card(i) });
const meaning = (i: number): QuickCheck => ({ id: `k${i}`, cardId: `c${i}`, type: 'meaning', prompt: `w${i}`, word: `w${i}`, options: ['right one', 'wrong one', 'other'], answer: 0, optionsIn: 'native' });
const gap = (i: number): QuickCheck => ({ id: `g${i}`, cardId: `c${i}`, type: 'gap', prompt: 'I ___ it.', options: [`w${i}`, 'nope'], answer: 0, optionsIn: 'target' });
const check = (q: QuickCheck): RoundItem => ({ kind: 'check', check: q, card: card(Number(q.cardId.slice(1))) });
const hidden = { includeHiddenElements: true };
// b20 (2B): the end cards' celebration card. A goal is a big celebration; "N more minutes" is the normal one.
const end = (big: boolean): SessionEnd => ({ minutes: 4, extra: !big, streakDays: null, streakFrom: null, planted: [], watered: [], card: 0, celebrated: false, stamp: String(big) });

beforeEach(() => {
  jest.clearAllMocks();
  resetSaves();
  resetFeel();
  mockApi.swipeCard.mockResolvedValue({ id: 'c1', stage: 2, known: false, hard: false, backInDays: 3, again: false } as never);
  mockApi.answerCheck.mockResolvedValue({ correct: true, stage: 2 });
});

describe('B: taps and sounds in Review', () => {
  test('the round screen loads the sounds when it shows', async () => {
    setRound([asCard(1)]);
    await render(<RoundScreen />);
    expect(prepareSounds).toHaveBeenCalled();
  });

  test('a swipe: a light tap, no sound', async () => {
    setRound([asCard(1), asCard(2), asCard(3)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Got it' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Hard' }));
    expect(impact.mock.calls).toEqual([[Haptics.ImpactFeedbackStyle.Light], [Haptics.ImpactFeedbackStyle.Light]]);
    expect(sound).not.toHaveBeenCalled();
  });

  // Build 12, item 90 (Hamid, 2026-12-09: more sounds): a wrong answer now has two gentle low notes too.
  test('a right answer: a success tap and the bright sound; a wrong answer: a soft warning and the low notes', async () => {
    setRound([check(meaning(1)), check(meaning(2)), asCard(3)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'right one' }));
    expect(notice).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
    expect(sound).toHaveBeenCalledWith('right');
    await fireEvent.press(screen.getByTestId('quick-check'));
    await waitFor(() => expect(screen.getByText('w2')).toBeOnTheScreen());
    jest.clearAllMocks();
    mockApi.answerCheck.mockResolvedValue({ correct: false, stage: 1 });
    await fireEvent.press(screen.getByRole('button', { name: 'wrong one' }));
    expect(notice.mock.calls).toEqual([[Haptics.NotificationFeedbackType.Warning]]);
    expect(sound.mock.calls).toEqual([['wrong']]);
  });

  test('the switch off: no taps (the sounds check the switch themselves)', async () => {
    setFeelOn(false);
    setRound([check(meaning(1)), asCard(2), asCard(3)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'right one' }));
    await fireEvent.press(screen.getByTestId('quick-check'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Got it' }));
    expect(impact).not.toHaveBeenCalled();
    expect(notice).not.toHaveBeenCalled();
  });

  test('the end cards: more minutes get a medium tap and the chime; a goal: a success tap and the longer chime', async () => {
    setRound([]);
    await render(<RoundScreen inTab />);
    await act(async () => setPhase('end', end(false)));
    await waitFor(() => expect(getRound().end?.celebrated).toBe(true));
    expect(impact.mock.calls).toEqual([[Haptics.ImpactFeedbackStyle.Medium]]);
    expect(sound.mock.calls).toEqual([['round']]);
    jest.clearAllMocks();
    await act(async () => setPhase('end', end(true)));
    await waitFor(() => expect(getRound().end?.celebrated).toBe(true));
    expect(notice.mock.calls).toEqual([[Haptics.NotificationFeedbackType.Success]]);
    expect(sound.mock.calls).toEqual([['big']]);
  });
});

describe('C: confetti over the whole screen', () => {
  test('a right answer: the confetti is on the screen, not inside the card; a wrong answer: none', async () => {
    setRound([check(meaning(1)), check(meaning(2)), asCard(3)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'right one' }));
    const confetti = screen.getByTestId('confetti', hidden);
    expect(within(screen.getByTestId('quick-check')).queryByTestId('confetti', hidden)).toBeNull();
    expect(confetti).toHaveStyle({ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 });
    expect(confetti.props.pointerEvents).toBe('none'); // it never takes a touch
  });

  test('Reduce Motion: no confetti, the tap still comes', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    setRound([check(meaning(1)), asCard(2)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'right one' }));
    expect(screen.queryByTestId('confetti', hidden)).toBeNull();
    expect(notice).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
    jest.mocked(useReducedMotion).mockReturnValue(false);
  });

  test('short and fast, in at least 5 bright theme colors', () => {
    expect(CONFETTI_MS).toBeGreaterThanOrEqual(700);
    expect(CONFETTI_MS).toBeLessThanOrEqual(900);
    expect(new Set(confettiColors).size).toBeGreaterThanOrEqual(5);
    const colors = new Set(makePieces().map((p) => p.color));
    expect([...colors].sort()).toEqual([...confettiColors].sort());
  });

  test('the pieces reach the whole screen: near the top, past both sides, and down past the bottom (found on the simulator)', () => {
    const W = 393;
    const H = 700;
    const pieces = makePieces();
    const steps = Array.from({ length: 41 }, (_, i) => i / 40);
    const highest = Math.min(...pieces.flatMap((pc) => steps.map((p) => burstPoint(pc, p, W, H).y)));
    expect(highest).toBeLessThan(H * 0.15);
    const ends = pieces.map((pc) => burstPoint(pc, 1, W, H));
    expect(Math.min(...ends.map((e) => e.x))).toBeLessThan(0);
    expect(Math.max(...ends.map((e) => e.x))).toBeGreaterThan(W);
    expect(ends.filter((e) => e.y > H * 0.85).length).toBeGreaterThan(pieces.length / 2);
  });
});

// V3 batch 3 (Figma PR2b, docs/product.md 7.0; it was round 5's play button): no speaker on a quick check, before or
// after the answer. Tests changed with Hamid's yes, 2026-12-08.
describe('C: no play button on a quick check (V3)', () => {
  test('pick the meaning: no button before or after the answer', async () => {
    setRound([check(meaning(1)), asCard(2)]);
    await render(<RoundScreen />);
    expect(within(screen.getByTestId('quick-check')).queryByRole('button', { name: 'Say the word' })).toBeNull();
    await fireEvent.press(within(screen.getByTestId('quick-check')).getAllByRole('button')[0]!);
    expect(within(screen.getByTestId('quick-check')).queryByRole('button', { name: 'Say the word' })).toBeNull();
  });

  test('fill the gap: no button before or after the answer', async () => {
    setRound([check(gap(1)), asCard(2)]);
    await render(<RoundScreen />);
    expect(within(screen.getByTestId('quick-check')).queryByRole('button', { name: 'Say the word' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'w1' }));
    expect(within(screen.getByTestId('quick-check')).queryByRole('button', { name: 'Say the word' })).toBeNull();
    expect(screen.getByTestId('quick-check')).toBeOnTheScreen(); // the answer waits for the learner
  });

  test('a wrong pick on a gap check shows no button either', async () => {
    mockApi.answerCheck.mockResolvedValue({ correct: false, stage: 1 });
    setRound([check(gap(1)), asCard(2)]);
    await render(<RoundScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'nope' }));
    expect(within(screen.getByTestId('quick-check')).queryByRole('button', { name: 'Say the word' })).toBeNull();
  });
});
