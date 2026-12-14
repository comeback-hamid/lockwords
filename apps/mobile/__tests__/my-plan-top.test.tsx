import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { Plan, PlanDeck } from '@/api/client';
import { PlanBox } from '@/components/chat/plan-box';
import { PlanBand, PlanView } from '@/decks';
import { PracticeButton, practiceRoom } from '@/decks/practice-button';
import { applyAppLanguage } from '@/i18n/app-language';
import { PlanSheet } from '@/onboarding/plan-sheet';
import { goalLine } from '@/profile/texts';
import { colors, layout } from '@/theme/theme';

// Next update, My plan (Hamid, 2026-12-14, TestFlight build 25; Figma V3 D1d 6151:2947):
// - the personal goal sentence goes from the top of My plan, the onboarding plan box and pop-up, and Profile;
//   in its place "Your next N words" with the plan's real size;
// - the title's number is rounded to the nearest hundred, never under 100 (Hamid, 2026-12-14: "I said rounded to
//   500"); the counts under it stay exact;
// - a deck with nothing to go says it is done, not "0 to go";
// - the floating Practice button is solid down to the bottom, so no deck row reads through or under it.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('@/platform/key-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const deck = (id: string, over: Partial<PlanDeck> = {}): PlanDeck => ({ id, position: 0, title: `Deck ${id}`, titleTranslation: null, kind: 'plan', wordCount: 13, state: 'ready', stages: Array(13).fill(0), growth: Array(13).fill(-1), planted: 0, started: false, ...over });
const SENTENCE = 'Ready for your interview on 20 January.';
const plan = (over: Partial<Plan> = {}): Plan => ({ goalWords: 511, learnedWords: 12, plantedWords: 12, sentence: SENTENCE, sentenceIn: { learning: SENTENCE, own: 'آماده برای مصاحبه‌ات در ۲۰ ژانویه.' }, deckCount: 2, wordsPerDay: 10, decks: [deck('a'), deck('b', { position: 1 })], ...over });
const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;

afterEach(async () => {
  await act(async () => applyAppLanguage({}));
});

describe('the top of My plan (Figma D1d)', () => {
  test('"YOUR PLAN", then "Your next N words" with the plan\'s size rounded in the hand font; the goal sentence is gone', async () => {
    await render(<PlanBand plan={plan()} />);
    expect(screen.getByText('YOUR PLAN')).toBeOnTheScreen();
    const title = screen.getByText('Your next 500 words'); // 511 rounded to the nearest hundred (Hamid, 2026-12-14)
    expect(flat(title.props.style).fontFamily).toBe('Caveat_700Bold');
    expect(title.props.accessibilityRole).toBe('header');
    expect(screen.getByText('12 planted · 499 to go')).toBeOnTheScreen();
    expect(screen.queryByText(SENTENCE)).toBeNull();
    expect(screen.queryByTestId('plan-sentence')).toBeNull();
  });

  test('a big plan groups its number: "Your next 1,000 words"', async () => {
    await render(<PlanBand plan={plan({ goalWords: 1040 })} />);
    expect(screen.getByText('Your next 1,000 words')).toBeOnTheScreen();
  });

  test('the title rounds to the nearest hundred, never under 100; the counts under it stay exact', async () => {
    const view = await render(<PlanBand plan={plan({ goalWords: 260, learnedWords: 12, plantedWords: 12 })} />);
    expect(screen.getByText('Your next 300 words')).toBeOnTheScreen();
    expect(screen.getByText('12 planted · 248 to go')).toBeOnTheScreen();
    await view.rerender(<PlanBand plan={plan({ goalWords: 1550 })} />);
    expect(screen.getByText('Your next 1,600 words')).toBeOnTheScreen();
    await view.rerender(<PlanBand plan={plan({ goalWords: 40, learnedWords: 0, plantedWords: 0 })} />);
    expect(screen.getByText('Your next 100 words')).toBeOnTheScreen();
  });

  test('the title is never cut with "…": no line limit, in English and in a long right-to-left language', async () => {
    const view = await render(<PlanBand plan={plan()} />);
    expect(screen.getByTestId('plan-title').props.numberOfLines).toBeUndefined();
    await act(async () => applyAppLanguage({ nativeLanguage: 'fa', learningLanguage: 'en', level: 'beginner', appLanguage: null }));
    await view.rerender(<PlanBand plan={plan()} />);
    const title = screen.getByTestId('plan-title');
    expect(title).toHaveTextContent(/500/);
    expect(title).not.toHaveTextContent('Your next');
    expect(title.props.numberOfLines).toBeUndefined();
    expect(screen.queryByText('آماده برای مصاحبه‌ات در ۲۰ ژانویه.')).toBeNull();
  });

  test('the band is shorter: no room kept for a tall Kai, and Kai is smaller', async () => {
    await render(<PlanBand plan={plan()} />);
    expect(flat(screen.getByTestId('plan-band-top').props.style).minHeight).toBeUndefined();
    const kai = flat(screen.getByTestId('plan-band-kai').props.style);
    expect(kai.position).toBe('absolute'); // beside the texts: he adds no height
    expect(screen.getByTestId('plan-band-kai').props.pointerEvents).toBe('none');
  });
});

describe('the goal sentence is gone everywhere else', () => {
  test('the plan box in the onboarding chat', async () => {
    await render(<PlanBox plan={plan()} onShowPlan={() => {}} />);
    expect(screen.getByText('Your next 500 words')).toBeOnTheScreen();
    expect(screen.queryByText(SENTENCE)).toBeNull();
  });

  test('the plan pop-up of onboarding', async () => {
    await render(<PlanSheet plan={plan()} visible onClose={() => {}} onPractice={() => {}} />);
    expect(screen.getByText('Your next 500 words')).toBeOnTheScreen();
    expect(screen.queryByText(SENTENCE)).toBeNull();
  });

  test('Profile: the goal box says the goal the learner picked or typed, never the line written from the chat', () => {
    const t = (key: string) => ({ 'onboarding.goal.work': 'Work', 'onboarding.goal.travel': 'Travel', 'profile.goal.none': 'Learn more words' })[key] ?? key;
    expect(goalLine({ goal: 'work', goalOther: null, targetNote: 'ready for a job interview' } as never, t as never)).toBe('Work');
    expect(goalLine({ goal: 'other', goalOther: ' for my wife ', targetNote: 'ready for a trip' } as never, t as never)).toBe('For my wife');
    expect(goalLine({ goal: 'travel', goalOther: null } as never, t as never)).toBe('Travel');
    expect(goalLine({ goal: 'something new', goalOther: null } as never, t as never)).toBe('Learn more words');
  });
});

describe('a deck row with nothing to go', () => {
  const line = (d: PlanDeck) => render(<PlanView plan={plan({ decks: [d], deckCount: 1 })} />);

  test('every word planted: "13 planted · done", never "0 to go"', async () => {
    await line(deck('a', { started: true, stages: Array(13).fill(1), growth: Array(13).fill(1), planted: 13 }));
    expect(screen.getByText('13 planted · done')).toBeOnTheScreen();
    expect(screen.queryByText(/0 to go/)).toBeNull();
  });

  test('one word: the text has its own plural form', async () => {
    await line(deck('a', { wordCount: 1, started: true, stages: [1], growth: [1], planted: 1 }));
    expect(screen.getByText('1 planted · done')).toBeOnTheScreen();
  });

  test('some to go: as before', async () => {
    await line(deck('a', { started: true, stages: [...Array(8).fill(1), ...Array(5).fill(0)], growth: [...Array(8).fill(1), ...Array(5).fill(-1)], planted: 8 }));
    expect(screen.getByText('8 planted · 5 to go')).toBeOnTheScreen();
  });

  test('the whole plan planted: the band says done too', async () => {
    await render(<PlanBand plan={plan({ goalWords: 40, plantedWords: 40, learnedWords: 40 })} />);
    expect(screen.getByText('40 planted · done')).toBeOnTheScreen();
  });
});

describe('the floating Practice button never shows a deck row through or under it', () => {
  test('a solid panel in the page colour from above the button down to the bottom of the screen', async () => {
    await render(<PracticeButton from="plan" bottom={104} />);
    const wrap = flat(screen.getByTestId('practice-button-wrap').props.style);
    expect(wrap).toMatchObject({ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.canvas, paddingBottom: 104, paddingHorizontal: layout.sideMargin });
    expect(wrap.paddingTop).toBeGreaterThan(0);
  });

  test('the list keeps room for the whole panel, so its last row scrolls fully above it', () => {
    const panel = 104 + layout.buttonHeight; // without the panel's own top room
    expect(practiceRoom(104)).toBeGreaterThan(panel + 12);
  });
});
