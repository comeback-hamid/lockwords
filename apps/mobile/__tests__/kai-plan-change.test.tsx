import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { KaiChat, KaiChoice, KaiMessage, KaiTurn } from '@/api/client';
import KaiChatScreen from '@/app/(tabs)/kai';
import { api } from '@/auth/boot';
import { asChoices, optionLabel, pendingChange, titleList } from '@/new-words/plan-change';
import { PlanChangeCard } from '@/new-words/plan-change-card';

// V2, stream H: the chat behind the Kai button. Four options (K1), one line per option, and the plan change (K5).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => effect(), [effect]);
  },
}));
jest.mock('@/auth/me-store', () => ({ useMe: () => ({ id: 'user-1', isGuest: true, createdAt: '' }) }));
jest.mock('@/auth/boot', () => ({ api: { fetchKaiChat: jest.fn(), openKaiChat: jest.fn(), sendKaiMessage: jest.fn(), setKaiTranslation: jest.fn(), planChanged: jest.fn(), fetchPlanChange: jest.fn(), addKaiWord: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
let n = 0;
const kai = (text: string, over: Partial<KaiMessage> = {}): KaiMessage => ({ id: `k${n++}`, from: 'kai', text, translation: `ES: ${text}`, createdAt: '2026-12-02T10:00:00.000Z', ...over });
const choice = (text: string, translation: string | null = null, action: KaiChoice['action'] = null): KaiChoice => ({ text, translation, action });
const MENU = [choice('Change my plan', 'Cambiar mi plan'), choice('Make my own deck', 'Hacer mi propio mazo'), choice('Add a word', 'Añadir una palabra'), choice('Ask a question', 'Hacer una pregunta')];
const chat = (over: Partial<KaiChat> = {}): KaiChat => ({ messages: [], options: [], choices: [], menu: MENU, translationOn: true, nativeLanguage: 'es', ...over });
const turn = (over: Partial<KaiTurn> = {}): { ok: true; turn: KaiTurn } => ({ ok: true, turn: { userMessage: null, messages: [], options: [], choices: [], action: null, ...over } });
const NOTHING = turn();
const option = (name: string) => screen.getByRole('button', { name });
const settle = async (ms = 0) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};
// Promises and timers take turns (a call answers, then Kai's typing bubble starts its clock): move the clock in small steps.
const pass = async (ms: number) => {
  for (let at = 0; at < ms; at += 250) await settle(250);
};
const CARD = { state: 'done' as const, added: ['Phrasal verbs for meetings', 'For email', 'For small talk'], harder: 8, changed: 0, removed: ['Everyday routines'] };

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }) as never);
  mockApi.fetchKaiChat.mockResolvedValue(chat());
  mockApi.openKaiChat.mockResolvedValue(NOTHING);
  mockApi.sendKaiMessage.mockResolvedValue(NOTHING);
  mockApi.setKaiTranslation.mockResolvedValue(undefined);
  mockApi.planChanged.mockResolvedValue(NOTHING);
  mockApi.fetchPlanChange.mockResolvedValue('working');
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('small rules', () => {
  test('an option shows one line: the learner’s language with the switch on, the learned language with it off', () => {
    expect(optionLabel(MENU[0]!, true)).toBe('Cambiar mi plan');
    expect(optionLabel(MENU[0]!, false)).toBe('Change my plan');
    expect(optionLabel(choice('Harder'), true)).toBe('Harder'); // no translation: the text itself
    expect(asChoices(undefined, ['a'])).toEqual([choice('a')]); // an older server sends texts only
  });
  test('a change Kai has not spoken about yet is picked up; a told one is not', () => {
    const started = (told: boolean) => kai('On it!', { planChange: { id: 'c1', state: 'working', told } });
    expect(pendingChange([kai('Hi'), started(false), kai('…')], new Set())).toBe('c1');
    expect(pendingChange([started(true)], new Set())).toBeNull();
    expect(pendingChange([started(false)], new Set(['c1']))).toBeNull();
    expect(pendingChange([kai('Hi')], new Set())).toBeNull();
  });
  test('the card names three decks at most', () => {
    expect(titleList(['a', 'b'])).toBe('a, b');
    expect(titleList(['a', 'b', 'c', 'd'])).toBe('a, b, c…');
  });
});

describe('the "What changed" card', () => {
  test('one row per kind of change, and the line about started decks', async () => {
    await render(<PlanChangeCard card={CARD} />);
    expect(screen.getByText('WHAT CHANGED')).toBeOnTheScreen();
    expect(screen.getByText('3 new decks: Phrasal verbs for meetings, For email, For small talk')).toBeOnTheScreen();
    expect(screen.getByText('8 decks are one step harder')).toBeOnTheScreen();
    expect(screen.getByText('Removed: Everyday routines')).toBeOnTheScreen();
    expect(screen.getByText('Decks you already started did not change.')).toBeOnTheScreen();
    expect(screen.queryByTestId('plan-change-changed')).toBeNull();
  });
  test('only what changed has a row; one deck reads as one', async () => {
    await render(<PlanChangeCard card={{ state: 'done', added: ['Cooking'], harder: 1, changed: 2, removed: [] }} />);
    expect(screen.getByText('1 new deck: Cooking')).toBeOnTheScreen();
    expect(screen.getByText('1 deck is one step harder')).toBeOnTheScreen();
    expect(screen.getByText('2 decks have other words')).toBeOnTheScreen();
    expect(screen.queryByTestId('plan-change-removed')).toBeNull();
  });
});

describe('the chat', () => {
  // V3 batch 2 (Hamid, 2026-12-08: "Max 3 everywhere now"): at most 3 tap answers. "Ask a question" goes: the learner
  // can always type a question.
  test('it opens with three options, in the learner’s language while the switch is on', async () => {
    await render(<KaiChatScreen />);
    await settle();
    for (const name of ['Cambiar mi plan', 'Hacer mi propio mazo', 'Añadir una palabra']) expect(option(name)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Hacer una pregunta' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Change my plan' })).toBeNull();
    // The switch off: the same three in the language being learned.
    await fireEvent.press(screen.getByRole('switch'));
    expect(option('Change my plan')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Cambiar mi plan' })).toBeNull();
  });

  test('a tap sends the text that was shown; then the four options are gone', async () => {
    mockApi.sendKaiMessage.mockResolvedValue(turn({ messages: [kai('What do you want to change?')], options: ['Harder', 'Easier'], choices: [choice('Harder', 'Más difícil'), choice('Easier', 'Más fácil')] }));
    await render(<KaiChatScreen />);
    await settle();
    await fireEvent.press(option('Cambiar mi plan'));
    await settle(1500);
    expect(mockApi.sendKaiMessage).toHaveBeenCalledWith('Cambiar mi plan');
    expect(option('Más difícil')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Añadir una palabra' })).toBeNull();
  });

  test('Kai’s own options win over the four', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('Shall we practice?')], options: ['Yes'], choices: [choice('Yes', 'Sí')] }));
    await render(<KaiChatScreen />);
    await settle();
    expect(option('Sí')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Cambiar mi plan' })).toBeNull();
  });

  // Round 5 (Tests replaced): the chat is a tab, so "Show my plan" opens the Decks tab instead of closing the chat.
  test('a plan change: the chat waits for it, then Kai says what changed with the card; "Show my plan" opens the Decks tab', async () => {
    mockApi.sendKaiMessage.mockResolvedValue(turn({ messages: [kai('On it! I am changing your plan…', { planChange: { id: 'c1', state: 'working', told: false } })] }));
    mockApi.planChanged.mockResolvedValue(turn({ messages: [kai('Done ✅ I changed your plan.', { planChanged: CARD }), kai('Want to see it?')], options: ['Change something else', 'Show my plan'], choices: [choice('Change something else', 'Cambiar otra cosa'), choice('Show my plan', 'Ver mi plan', 'show_plan')] }));
    await render(<KaiChatScreen />);
    await settle();
    await fireEvent.changeText(screen.getByLabelText('Message'), 'These are too easy. I want more phrasal verbs.');
    await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
    await pass(1500);
    expect(screen.getByLabelText('Kai: On it! I am changing your plan…')).toBeOnTheScreen();
    // The server is still working: the chat asks again and Kai has not spoken.
    expect(mockApi.fetchPlanChange).toHaveBeenCalledWith('c1');
    await pass(2500);
    expect(mockApi.fetchPlanChange.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(mockApi.planChanged).not.toHaveBeenCalled();
    expect(screen.queryByTestId('reply-options')).toBeNull();

    mockApi.fetchPlanChange.mockResolvedValue('done');
    await pass(2500);
    expect(mockApi.planChanged).toHaveBeenCalledWith('c1');
    await pass(3000);
    expect(screen.getByLabelText('Kai: Done ✅ I changed your plan.')).toBeOnTheScreen();
    expect(screen.getByTestId('plan-change-card')).toBeOnTheScreen();
    expect(screen.getByText('8 decks are one step harder')).toBeOnTheScreen();
    expect(option('Cambiar otra cosa')).toBeOnTheScreen();
    expect(mockApi.planChanged).toHaveBeenCalledTimes(1);

    await fireEvent.press(option('Ver mi plan'));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/decks');
    expect(mockApi.sendKaiMessage).toHaveBeenCalledTimes(1); // "Show my plan" is not sent to Kai
  });

  test('a change that ended while the chat was closed: Kai says so when the chat opens', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('On it!', { planChange: { id: 'c9', state: 'done', told: false } })] }));
    mockApi.fetchPlanChange.mockResolvedValue('done');
    mockApi.planChanged.mockResolvedValue(turn({ messages: [kai('Done ✅ I changed your plan.', { planChanged: CARD })] }));
    await render(<KaiChatScreen />);
    await pass(3000);
    expect(mockApi.planChanged).toHaveBeenCalledWith('c9');
    expect(mockApi.openKaiChat).not.toHaveBeenCalled();
    expect(screen.getByTestId('plan-change-card')).toBeOnTheScreen();
  });

  test('a failed change shows Kai’s line and no card', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('On it!', { planChange: { id: 'c2', state: 'failed', told: false } })] }));
    mockApi.fetchPlanChange.mockResolvedValue('failed');
    mockApi.planChanged.mockResolvedValue(turn({ messages: [kai('I could not change your plan this time.', { planChanged: { state: 'failed', added: [], harder: 0, changed: 0, removed: [] } })] }));
    await render(<KaiChatScreen />);
    await pass(3000);
    expect(screen.getByLabelText('Kai: I could not change your plan this time.')).toBeOnTheScreen();
    expect(screen.queryByTestId('plan-change-card')).toBeNull();
  });

  // Round 5 (Figma KT2): the button no longer names the deck; the added card says the word comes in the next round.
  test('the word’s button says "Add to my words"', async () => {
    mockApi.fetchKaiChat.mockResolvedValue(chat({ messages: [kai('You say **to go**', { word: { word: 'to go', translation: 'para llevar', example: 'A coffee **to go**, please.', exampleTranslation: 'Un café para llevar, por favor.', addTo: 'Random Words 1', addToLabel: 'Random words · December', added: false, already: false } })] }));
    await render(<KaiChatScreen />);
    await settle();
    expect(screen.getByRole('button', { name: 'Add to my words' })).toBeOnTheScreen();
  });
});
