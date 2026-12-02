import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { createApi, type KaiOnboardingReply, type Plan, type PlanStatus } from '@/api/client';
import KaiScreen from '@/app/onboarding/kai';
import { api } from '@/auth/boot';
import { firstDeck, PlanBox } from '@/components/chat/plan-box';
import { PlanSteps } from '@/components/chat/plan-steps';
import { markOnboardingFinished } from '@/onboarding/finished';
import { startFirstRound } from '@/review/first-round';
import { chatBody, isSkip, nextBuiltIn, optionLabel, withBuiltInAnswer } from '@/onboarding/kai-questions';
import { ENGLISH_SCRIPT, kaiStateFor, makeScript } from '@/onboarding/kai-script';
import { resetAnswers, setAnswers } from '@/onboarding/store';

// V2 onboarding chat (O10 to O11): the name, Kai's 2 to 4 questions, "Making your plan", the plan box, the plan
// pop-up and the first round. Replaces the V1 chat tests (chat language, first deck, Generate).
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({}) }));
jest.mock('@/auth/boot', () => ({
  api: { saveChat: jest.fn(), kaiReply: jest.fn(), kaiOnboarding: jest.fn(), startPlan: jest.fn(), fetchPlanStatus: jest.fn(), fetchPlan: jest.fn(), fetchKaiScript: jest.fn(), fetchKaiChat: jest.fn(), setKaiTranslation: jest.fn() },
}));
jest.mock('@/onboarding/finished', () => ({ markOnboardingFinished: jest.fn(async () => {}) }));
jest.mock('@/review/first-round', () => ({ startFirstRound: jest.fn(async () => true) }));
jest.mock('@/onboarding/kai-questions', () => ({ ...jest.requireActual('@/onboarding/kai-questions'), PLAN_POLL_MS: 1 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mockApi = jest.mocked(api);
const kaiSays = (text: string) => screen.getByLabelText(`Kai: ${text}`);
const kaiState = () => screen.getByTestId('kai-canvas').props.state;
const button = (name: string) => screen.getByRole('button', { name });
const send = async (text: string) => {
  await fireEvent.changeText(screen.getByLabelText('Message'), text);
  await fireEvent.press(button('Send'));
};

const steps = (done: number): PlanStatus['steps'] => (['pick', 'tailor', 'check', 'first_deck', 'pictures'] as const).map((key, i) => ({ key, done: i < done }));
const deck = (n: number, over: Partial<Plan['decks'][number]> = {}): Plan['decks'][number] => ({ id: `d${n}`, position: n, title: `Deck ${n}`, titleTranslation: null, kind: 'plan', wordCount: 20, state: n === 0 ? 'ready' : 'skeleton', stages: Array(20).fill(0), started: false, ...over });
const plan: Plan = { goalWords: 1000, learnedWords: 0, sentence: 'Ready for your interview on 20 January.', deckCount: 40, wordsPerDay: 10, decks: [deck(0, { title: 'Your job interview', titleTranslation: 'Tu entrevista de trabajo', pictureUrl: 'http://localhost/pictures/p1' }), deck(1, { title: 'Food and eating out' })] };
const question = (text: string, options?: string[]): KaiOnboardingReply => ({ done: false, lines: [{ text, translation: `ES ${text}` }], ...(options ? { options: options.map((o) => ({ text: o, translation: `ES ${o}` })) } : {}), answers: {} });
const done = (answers: KaiOnboardingReply['answers']): KaiOnboardingReply => ({ done: true, lines: [{ text: 'Got it! ✏️' }], answers });

// A Spanish speaker who learns English for work, at B1.
beforeEach(() => {
  jest.clearAllMocks();
  resetAnswers();
  setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'es', name: 'Spanish' }, level: 'intermediate', goal: 'work' });
  mockApi.fetchKaiScript.mockResolvedValue({ native: Object.fromEntries(Object.entries(ENGLISH_SCRIPT).map(([k, v]) => [k, `ES ${v}`])), learning: ENGLISH_SCRIPT });
  mockApi.saveChat.mockImplementation(async (c) => c);
  mockApi.kaiReply.mockImplementation(async (_step, text) => ({ onScript: true, answer: text }));
  mockApi.kaiOnboarding
    .mockReset()
    .mockResolvedValueOnce(question('You learn English for **work**. What do you do?'))
    .mockResolvedValueOnce(question('Last question: what do you want to learn first?', ['Words for my interview', 'Talking in meetings', 'You choose for me']))
    .mockResolvedValue(done({ occupation: 'Product designer', firstWords: 'Words for my interview' }));
  mockApi.startPlan.mockResolvedValue({ state: 'making', steps: steps(0) });
  mockApi.fetchPlanStatus.mockReset().mockResolvedValueOnce({ state: 'making', steps: steps(2) }).mockResolvedValue({ state: 'ready', steps: steps(5) });
  mockApi.startPlan.mockReset().mockResolvedValue({ state: 'making', steps: steps(0) });
  mockApi.kaiReply.mockReset().mockImplementation(async (_step, text) => ({ onScript: true, answer: text }));
  mockApi.saveChat.mockReset().mockImplementation(async (c) => c);
  mockApi.fetchPlan.mockResolvedValue(plan);
  mockApi.setKaiTranslation.mockResolvedValue(undefined);
});

async function open() {
  await render(<KaiScreen />);
  await waitFor(() => expect(kaiSays('I’ll help you learn English words. What’s your name?')).toBeOnTheScreen());
}
// Name, the job, a tapped option: the chat is over and the plan is being made.
async function toThePlan() {
  await open();
  await send('Maya');
  await waitFor(() => expect(kaiSays('You learn English for work. What do you do?')).toBeOnTheScreen());
  await send('Product designer');
  await waitFor(() => expect(button('Words for my interview')).toBeOnTheScreen());
  await fireEvent.press(button('Words for my interview'));
}

describe('Kai asks, the learner answers', () => {
  test('name → Kai’s questions from the server → the answers are saved → the plan is asked for', async () => {
    await toThePlan();
    await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
    expect(kaiSays('Nice to meet you, Maya! 🌱')).toBeOnTheScreen();
    // The name is saved before Kai's first question; the answers before the plan is made.
    expect(mockApi.saveChat).toHaveBeenNthCalledWith(1, { name: 'Maya' });
    expect(mockApi.saveChat).toHaveBeenLastCalledWith({ name: 'Maya', occupation: 'Product designer', firstWords: 'Words for my interview' });
    expect(mockApi.saveChat.mock.invocationCallOrder.at(-1)!).toBeLessThan(mockApi.startPlan.mock.invocationCallOrder[0]!);
    // Each call carries the chat so far.
    expect(mockApi.kaiOnboarding).toHaveBeenNthCalledWith(1, []);
    expect(mockApi.kaiOnboarding).toHaveBeenNthCalledWith(2, [{ from: 'kai', text: 'You learn English for **work**. What do you do?' }, { from: 'user', text: 'Product designer' }]);
    expect(mockApi.kaiOnboarding.mock.calls[2]![0].at(-1)).toEqual({ from: 'user', text: 'Words for my interview' });
  });

  test('an open question has no options; a question with options shows them with the hint', async () => {
    await open();
    await send('Maya');
    await waitFor(() => expect(kaiSays('You learn English for work. What do you do?')).toBeOnTheScreen());
    expect(screen.queryByTestId('reply-options')).toBeNull();
    await send('no'); // a short answer skips the question: it goes to Kai like any answer
    await waitFor(() => expect(button('Talking in meetings')).toBeOnTheScreen());
    expect(screen.getByText('Tap an option, or type your own')).toBeOnTheScreen();
    expect(mockApi.kaiOnboarding.mock.calls[1]![0].at(-1)).toEqual({ from: 'user', text: 'no' });
  });

  test('a question instead of a name: Kai answers and asks again', async () => {
    await open();
    mockApi.kaiReply.mockResolvedValueOnce({ onScript: false, lines: ['😊 So I can **greet you**!'], translations: ['😊 ¡Para saludarte!'] });
    await send('Why?');
    await waitFor(() => expect(kaiSays('So, what’s your name? 😊')).toBeOnTheScreen());
    expect(mockApi.kaiReply).toHaveBeenCalledWith('name', 'Why?', [], 'target');
    expect(mockApi.kaiOnboarding).not.toHaveBeenCalled();
  });

  test('Kai cannot be reached for the name: the typed text is the name', async () => {
    await open();
    mockApi.kaiReply.mockRejectedValueOnce(new Error('down'));
    await send('Maya');
    await waitFor(() => expect(kaiSays('Nice to meet you, Maya! 🌱')).toBeOnTheScreen());
  });

  test('the server cannot ask: Kai asks its two own questions, and the plan is still made', async () => {
    mockApi.kaiOnboarding.mockReset().mockRejectedValue(new Error('down'));
    await open();
    await send('Maya');
    await waitFor(() => expect(kaiSays('What do you do? Your job, or what you study 💼')).toBeOnTheScreen());
    await send('Nurse');
    await waitFor(() => expect(kaiSays('What do you want to learn first? ✏️')).toBeOnTheScreen());
    await send('no');
    await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
    expect(mockApi.saveChat).toHaveBeenLastCalledWith({ name: 'Maya', occupation: 'Nurse' }); // "no" skipped the second one
  });
});

describe('the translation switch', () => {
  test('off for B1: Kai’s lines and the options are in the language being learned', async () => {
    await open();
    expect(screen.getByRole('switch', { name: 'Translation, off' })).toBeOnTheScreen();
    expect(screen.getByText('ES')).toBeOnTheScreen();
    expect(screen.queryByTestId('translation-divider')).toBeNull();
    expect(mockApi.fetchKaiChat).not.toHaveBeenCalled(); // a new learner has no saved choice to read
    await send('Maya');
    await waitFor(() => expect(kaiSays('You learn English for work. What do you do?')).toBeOnTheScreen());
    await send('Designer');
    await waitFor(() => expect(button('Talking in meetings')).toBeOnTheScreen());
    expect(screen.queryByRole('button', { name: 'ES Talking in meetings' })).toBeNull();
  });

  test('on for Brand new and Beginner: each Kai line has the learner’s language under it, and options show only in that language', async () => {
    setAnswers({ level: 'beginner' });
    await open();
    expect(screen.getByRole('switch', { name: 'Translation, on' })).toBeOnTheScreen();
    expect(screen.getByText('ES Hi! I’m Kai 👋')).toBeOnTheScreen();
    await send('Maya');
    await waitFor(() => expect(screen.getByText('ES You learn English for **work**. What do you do?'.replaceAll('**', ''))).toBeOnTheScreen());
    await send('Designer');
    await waitFor(() => expect(button('ES Talking in meetings')).toBeOnTheScreen());
    expect(screen.queryByRole('button', { name: 'Talking in meetings' })).toBeNull();
    // Turning it off shows the options in English and saves the choice.
    await fireEvent.press(screen.getByRole('switch', { name: 'Translation, on' }));
    expect(button('Talking in meetings')).toBeOnTheScreen();
    expect(mockApi.setKaiTranslation).toHaveBeenCalledWith(false);
  });

  test('both languages English: no script is loaded', async () => {
    setAnswers({ learning: { code: 'es', name: 'Spanish' }, speaks: { code: 'en', name: 'English' } });
    await render(<KaiScreen />);
    await waitFor(() => expect(mockApi.fetchKaiScript).toHaveBeenCalledWith('English', 'Spanish'));
    resetAnswers();
  });
});

describe('Making your plan → Your plan is ready', () => {
  test('the box shows the server’s steps; from here there is no text box', async () => {
    let ready!: (s: PlanStatus) => void;
    mockApi.fetchPlanStatus.mockReset().mockResolvedValueOnce({ state: 'making', steps: steps(2) }).mockReturnValue(new Promise((resolve) => (ready = resolve)));
    await toThePlan();
    await waitFor(() => expect(screen.getAllByTestId('plan-step-done')).toHaveLength(2));
    expect(kaiSays('Perfect. I’m making your plan now… ✨')).toBeOnTheScreen();
    expect(screen.getByText('MAKING YOUR PLAN')).toBeOnTheScreen();
    expect(screen.getAllByTestId('plan-step')).toHaveLength(3);
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(kaiState()).toBe('making');
    await act(async () => ready({ state: 'ready', steps: steps(5) }));
    await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
  });

  test('the plan box: the numbers, the sentence, the first deck with its picture; only two ways on', async () => {
    await toThePlan();
    await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
    expect(kaiSays('Done, Maya! 🎉 I designed a plan for you.')).toBeOnTheScreen();
    const box = within(screen.getByTestId('plan-box'));
    for (const text of ['Your next 1,000 words', 'Ready for your interview on 20 January.', '40', 'DECKS', '1,000', 'WORDS', '10', 'A DAY', 'FIRST DECK', 'Your job interview', '20 words · made for you']) expect(box.getByText(text)).toBeOnTheScreen();
    expect(box.getByTestId('plan-first-deck-picture').props.source).toEqual([{ uri: 'http://localhost/pictures/p1' }]);
    expect(button('Show the plan')).toBeOnTheScreen();
    expect(button('Let’s practice your first deck')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(kaiState()).toBe('celebrate');
  });

  test('"Show the plan" opens the pop-up with every deck; X closes it; its button starts the round too', async () => {
    await toThePlan();
    await waitFor(() => expect(button('Show the plan')).toBeOnTheScreen());
    await fireEvent.press(button('Show the plan'));
    const sheet = within(screen.getByTestId('plan-sheet'));
    expect(sheet.getByRole('header', { name: 'Your plan' })).toBeOnTheScreen();
    expect(sheet.getByText('Food and eating out')).toBeOnTheScreen();
    await fireEvent.press(sheet.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('plan-sheet')).toBeNull();
    await fireEvent.press(button('Show the plan'));
    await fireEvent.press(within(screen.getByTestId('plan-sheet')).getByRole('button', { name: 'Let’s practice your first deck' }));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/review/round?tutorial=1'));
  });

  test('"Let’s practice your first deck" finishes onboarding and opens the first round with the tutorial', async () => {
    await toThePlan();
    await waitFor(() => expect(button('Let’s practice your first deck')).toBeOnTheScreen());
    await fireEvent.press(button('Let’s practice your first deck'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/review/round?tutorial=1'));
    expect(markOnboardingFinished).toHaveBeenCalled();
    expect(startFirstRound).toHaveBeenCalledTimes(1);
  });

  // Code review 2026-12-02 (docs/v2/code-review.md, A6): the answers live only in memory. An app killed after the plan
  // was made but before Practice started onboarding again, and a new level there kept the old plan. Onboarding now
  // counts as finished as soon as the plan is ready; the Review tab starts the first round's tutorial by itself.
  test('onboarding counts as finished as soon as the plan is ready, before Practice is tapped', async () => {
    await toThePlan();
    await waitFor(() => expect(button('Let’s practice your first deck')).toBeOnTheScreen());
    expect(markOnboardingFinished).toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled(); // the chat stays open: the learner still sees the plan
  });

  test('the round cannot be loaded: Review home opens instead, never a dead end', async () => {
    jest.mocked(startFirstRound).mockResolvedValueOnce(false);
    await toThePlan();
    await waitFor(() => expect(button('Let’s practice your first deck')).toBeOnTheScreen());
    await fireEvent.press(button('Let’s practice your first deck'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/review'));
  });
});

describe('the plan could not be made', () => {
  test('the server says failed: a kind line and Try again, which asks again and shows the plan', async () => {
    mockApi.fetchPlanStatus.mockReset().mockResolvedValueOnce({ state: 'failed', steps: steps(1) }).mockResolvedValue({ state: 'ready', steps: steps(5) });
    await toThePlan();
    await waitFor(() => expect(button('Try again')).toBeOnTheScreen());
    expect(kaiSays('I could not make your plan this time 😔 Your answers are safe. Tap Try again.')).toBeOnTheScreen();
    expect(screen.queryByTestId('plan-box')).toBeNull();
    expect(screen.queryByLabelText('Message')).toBeNull();
    await fireEvent.press(button('Try again'));
    await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
    expect(mockApi.startPlan).toHaveBeenCalledTimes(2);
    expect(screen.getAllByTestId('plan-steps')).toHaveLength(1); // the old box is gone
  });

  test('asking for the plan fails (no connection): the same Try again', async () => {
    mockApi.startPlan.mockRejectedValueOnce(new Error('down'));
    await toThePlan();
    await waitFor(() => expect(button('Try again')).toBeOnTheScreen());
    await fireEvent.press(button('Try again'));
    await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
  });

  test('saving the answers fails: the plan is made all the same', async () => {
    mockApi.saveChat.mockRejectedValue(new Error('down'));
    await toThePlan();
    await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
  });
});

describe('small rules', () => {
  test('a short "no" skips a question', () => {
    expect(['no', 'No.', 'skip', 'You choose for me', 'I don’t know'.replace('’', "'"), 'no date'].map(isSkip)).toEqual([true, true, true, true, true, true]);
    expect(['No idea about that yet', 'Nurse', 'nothing special, just travel'].map(isSkip)).toEqual([false, false, false]);
  });

  test('an option is one line: the learner’s language with the switch on, the learned language with it off', () => {
    const o = { text: 'Talking in meetings', translation: 'Hablar en reuniones' };
    expect(optionLabel(o, true)).toBe('Hablar en reuniones');
    expect(optionLabel(o, false)).toBe('Talking in meetings');
    expect(optionLabel({ text: 'Talking in meetings' }, true)).toBe('Talking in meetings');
  });

  test('Kai’s own questions: the job first, then what first, then enough', () => {
    expect(nextBuiltIn([], [])).toBe('askJob');
    expect(nextBuiltIn([{ from: 'kai', text: 'q' }, { from: 'user', text: 'a' }], ['askJob'])).toBe('askFirst');
    expect(nextBuiltIn([{ from: 'kai', text: 'q' }, { from: 'user', text: 'a' }], [])).toBe('askFirst'); // the server asked the first one
    expect(nextBuiltIn([], ['askJob', 'askFirst'])).toBeNull();
    expect(withBuiltInAnswer({}, 'askJob', ' Nurse ')).toEqual({ occupation: 'Nurse' });
    expect(withBuiltInAnswer({ occupation: 'Nurse' }, 'askFirst', 'no')).toEqual({ occupation: 'Nurse' });
  });

  test('only what the learner said is saved', () => {
    expect(chatBody('Maya', {})).toEqual({ name: 'Maya' });
    expect(chatBody('Maya', { occupation: 'Nurse', targetDate: '2027-01-20', targetNote: 'ready', firstWords: 'hospital words' })).toEqual({ name: 'Maya', occupation: 'Nurse', targetDate: '2027-01-20', targetNote: 'ready', firstWords: 'hospital words' });
  });

  test('Kai’s fixed lines: the learned language on top, the learner’s own under it; no loaded script = English', () => {
    const maps = { native: { hi: 'سلام! من کای هستم 👋', niceToMeet: 'خوشوقتم، **{name}**! 🌱' }, learning: { hi: '¡Hola! Soy Kai 👋', niceToMeet: '¡Mucho gusto, **{name}**! 🌱' } };
    expect(makeScript(maps).line('hi')).toEqual({ text: '¡Hola! Soy Kai 👋', translation: 'سلام! من کای هستم 👋' });
    expect(makeScript(maps).line('niceToMeet', { name: 'Sara' })).toEqual({ text: '¡Mucho gusto, **Sara**! 🌱', translation: 'خوشوقتم، **Sara**! 🌱' });
    expect(makeScript(maps).line('makingPlan').text).toBe(ENGLISH_SCRIPT.makingPlan); // a missing key falls back to English
    expect(makeScript(null).line('hi')).toEqual({ text: 'Hi! I’m Kai 👋' });
    expect(makeScript({ native: ENGLISH_SCRIPT, learning: ENGLISH_SCRIPT }).line('hi')).toEqual({ text: 'Hi! I’m Kai 👋' }); // the same line is not shown twice
  });

  test('Kai’s pose: making while the plan is made, oops when it failed, celebrate when it is ready', () => {
    const base = { opened: false, typing: false, waiting: false, composerText: false, quiet: false, failed: false };
    expect(kaiStateFor({ ...base, step: 'making', typing: true })).toBe('making');
    expect(kaiStateFor({ ...base, step: 'failed' })).toBe('oops');
    expect(kaiStateFor({ ...base, step: 'ready' })).toBe('celebrate');
    expect(kaiStateFor({ ...base, step: 'questions', waiting: true })).toBe('thinking');
  });

  test('the first deck is the first deck of the plan itself, after any single-word decks', () => {
    expect(firstDeck({ decks: [deck(0, { kind: 'random', title: 'Random words · December' }), deck(1)] })!.id).toBe('d1');
    expect(firstDeck({ decks: [] })).toBeNull();
  });

  test('plan box without a picture or a sentence still shows; the title’s translation shows with the switch on', async () => {
    await render(<PlanBox plan={{ ...plan, sentence: '', decks: [deck(0, { title: 'Your job interview', titleTranslation: 'Tu entrevista de trabajo' })] }} showTranslation onShowPlan={jest.fn()} />);
    expect(screen.queryByTestId('plan-first-deck-picture')).toBeNull();
    expect(screen.getByText('Tu entrevista de trabajo')).toBeOnTheScreen();
  });

  test('plan steps: the bar follows the done steps', async () => {
    await render(<PlanSteps steps={steps(3)} />);
    expect(screen.getByTestId('plan-steps-bar').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ width: '60%' })]));
    expect(screen.getByLabelText('Making your plan, step 3 of 5')).toBeOnTheScreen();
  });
});

test('the client: the turn, the plan calls, and "no plan yet" is null', async () => {
  const calls: { url: string; method: string; body: unknown }[] = [];
  const fakeFetch = (async (input: Request) => {
    const body = input.method === 'GET' ? undefined : await input.text();
    calls.push({ url: input.url, method: input.method, body: body ? JSON.parse(body) : undefined });
    if (input.url.endsWith('/v1/plan') && input.method === 'GET') return new Response(JSON.stringify({ error: 'no_plan' }), { status: 404, headers: { 'content-type': 'application/json' } });
    return new Response(JSON.stringify({ state: 'making', steps: [], done: false, lines: [], answers: {} }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  const real = createApi({ baseUrl: 'http://server', getToken: async () => 't', fetch: fakeFetch });
  await real.kaiOnboarding([{ from: 'user', text: 'hi' }]);
  await real.startPlan();
  await real.fetchPlanStatus();
  expect(await real.fetchPlan()).toBeNull();
  expect(calls.map((c) => `${c.method} ${c.url.replace('http://server', '')}`)).toEqual(['POST /v1/kai/onboarding', 'POST /v1/plan', 'GET /v1/plan/status', 'GET /v1/plan']);
  expect(calls[0]!.body).toEqual({ turns: [{ from: 'user', text: 'hi' }] });
});
