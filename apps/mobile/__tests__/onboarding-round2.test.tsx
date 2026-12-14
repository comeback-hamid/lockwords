import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import type { KaiOnboardingReply, Plan, PlanStatus } from '@/api/client';
import KaiScreen from '@/app/onboarding/kai';
import { api } from '@/auth/boot';
import { PlanBox } from '@/components/chat/plan-box';
import { PlanSteps } from '@/components/chat/plan-steps';
import { TextLanguage } from '@/i18n';
import { chatBody, chatTextLanguage, nextBuiltIn, planInOneLanguage, withBuiltInAnswer } from '@/onboarding/kai-questions';
import faTexts from '@/i18n/locales/fa.json';
import { ENGLISH_SCRIPT } from '@/onboarding/kai-script';
import { resetAnswers, setAnswers } from '@/onboarding/store';

// Round 2 (docs/v2/round-2.md). Part 1: a button, a tap option, a menu row and a status step is one line, in the
// learner's own language while the chat's translation switch is on, in the learned language while it is off.
// Part 8: Kai always asks the goal question, and its answer is saved as `goal`.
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
const button = (name: string) => screen.getByRole('button', { name });
const send = async (text: string) => {
  await fireEvent.changeText(screen.getByLabelText('Message'), text);
  await fireEvent.press(button('Send'));
};
const steps = (done: number): PlanStatus['steps'] => (['pick', 'tailor', 'check', 'first_deck', 'pictures'] as const).map((key, i) => ({ key, done: i < done }));
const deck = (n: number, over: Partial<Plan['decks'][number]> = {}): Plan['decks'][number] => ({ id: `d${n}`, position: n, title: `Deck ${n}`, titleTranslation: null, kind: 'plan', wordCount: 20, state: n === 0 ? 'ready' : 'skeleton', stages: Array(20).fill(0), started: false, ...over });
const plan: Plan = {
  goalWords: 1000, learnedWords: 0, deckCount: 40, wordsPerDay: 10,
  sentence: 'Grow your English to C2.', sentenceIn: { learning: 'Grow your English to C2.', own: 'انگلیسی‌ات را به C2 برسان.' },
  decks: [deck(0, { title: 'Pitch to investors', titleTranslation: 'ارائه به سرمایه‌گذاران', pictureUrl: 'http://localhost/pictures/p1' }), deck(1, { title: 'Food and eating out', titleTranslation: 'غذا و رستوران' })],
};
const question = (text: string, options?: string[]): KaiOnboardingReply => ({ done: false, lines: [{ text, translation: `FA ${text}` }], ...(options ? { options: options.map((o) => ({ text: o, translation: `FA ${o}` })) } : {}), answers: {} });

let ready!: (s: PlanStatus) => void;
// A Persian speaker who learns English, at C1: the app's own text is English, the switch starts off.
beforeEach(() => {
  jest.clearAllMocks();
  resetAnswers();
  setAnswers({ learning: { code: 'en', name: 'English' }, speaks: { code: 'fa', name: 'Persian' }, level: 'advanced', goal: 'work' });
  mockApi.fetchKaiScript.mockResolvedValue({ native: Object.fromEntries(Object.entries(ENGLISH_SCRIPT).map(([k, v]) => [k, `FA ${v}`])), learning: ENGLISH_SCRIPT });
  mockApi.saveChat.mockReset().mockImplementation(async (c) => c);
  mockApi.kaiReply.mockReset().mockImplementation(async (_step, text) => ({ onScript: true, answer: text }));
  mockApi.kaiOnboarding
    .mockReset()
    .mockResolvedValueOnce(question('What do you do?'))
    .mockResolvedValueOnce(question('What do you want to reach in the next 3 to 6 months?', ['Speak like a native', 'Lead meetings']))
    .mockResolvedValue({ done: true, lines: [{ text: 'Got it! ✏️' }], answers: { occupation: 'Founder', goal: 'Speak like a native', firstWords: 'Pitch to investors' } });
  mockApi.startPlan.mockReset().mockResolvedValue({ state: 'making', steps: steps(0) });
  mockApi.fetchPlanStatus.mockReset().mockResolvedValueOnce({ state: 'making', steps: steps(2) }).mockReturnValue(new Promise((resolve) => (ready = resolve)));
  mockApi.fetchPlan.mockResolvedValue(plan);
  mockApi.setKaiTranslation.mockResolvedValue(undefined);
});

// The chat up to "Making your plan" (the plan waits for `ready`).
async function toMaking() {
  await render(<KaiScreen />);
  await waitFor(() => expect(kaiSays('I’ll help you learn English words. What’s your name?')).toBeOnTheScreen());
  await send('Hamid');
  await waitFor(() => expect(kaiSays('What do you do?')).toBeOnTheScreen());
  await send('Founder');
  await waitFor(() => expect(screen.getByTestId('reply-options')).toBeOnTheScreen());
  await fireEvent.press(screen.getAllByTestId('reply-option')[0]!);
  await waitFor(() => expect(screen.getAllByTestId('plan-step-done')).toHaveLength(2));
}
// b20-language-guess (2026-12-12): the Persian texts were made again (spoken Persian, reviewed), so the app's Persian
// texts are read from fa.json here (tests changed: they named the old Persian words). The rules did not change.
const fa = (key: keyof typeof faTexts, vars: Record<string, string> = {}) => Object.entries(vars).reduce((text, [k, v]) => text.replace(`{${k}}`, v), faTexts[key] as string);
const FA_STEPS = [fa('onboarding.plan.making'), fa('onboarding.plan.stepPick'), fa('onboarding.plan.stepTailor'), fa('onboarding.plan.stepCheck'), fa('onboarding.plan.stepFirstDeck'), fa('onboarding.plan.stepPictures')];
const EN_STEPS = ['MAKING YOUR PLAN', 'Picked the best plan for your level and goal', 'Added words for you', 'Checked every word', 'Preparing your first deck', 'Drawing pictures for your first words'];

describe('part 1: one line, never two', () => {
  test('"Making your plan": the switch on shows the title and every step in the learner’s own language only; off, in the learned language only', async () => {
    await toMaking();
    const box = () => within(screen.getByTestId('plan-steps'));
    for (const text of EN_STEPS) expect(box().getByText(text)).toBeOnTheScreen(); // C1: the switch starts off
    await fireEvent.press(screen.getByRole('switch', { name: 'Translation, off' }));
    for (const text of FA_STEPS) expect(box().getByText(text)).toBeOnTheScreen();
    for (const text of EN_STEPS) expect(box().queryByText(text)).toBeNull();
    expect(box().getAllByTestId(/^plan-step(-done)?$/)).toHaveLength(5); // one line per step
    // Build 23 (Hamid, 2026-12-13): Kai's spoken bubble shows one language too: with the switch on, only the translation.
    expect(kaiSays('Perfect. I’m making your plan now… ✨')).toBeOnTheScreen();
    expect(screen.getByText(/^FA Perfect\. I’m making your plan now…/)).toBeOnTheScreen();
    expect(screen.queryByText('Perfect. I’m making your plan now… ✨')).toBeNull();
  });

  test('a brand-new learner (the switch starts on) sees "Making your plan" in their own language; turning the switch off shows the learned language', async () => {
    setAnswers({ level: 'brand_new' });
    await toMaking();
    const box = () => within(screen.getByTestId('plan-steps'));
    for (const text of FA_STEPS) expect(box().getByText(text)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('switch', { name: 'Translation, on' }));
    for (const text of EN_STEPS) expect(box().getByText(text)).toBeOnTheScreen();
    for (const text of FA_STEPS) expect(box().queryByText(text)).toBeNull();
  });

  test('the plan box and the button under the chat: one language, by the switch', async () => {
    await toMaking();
    ready({ state: 'ready', steps: steps(5) });
    await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
    const box = () => within(screen.getByTestId('plan-box'));
    for (const text of ['Your next 1,000 words', 'DECKS', 'WORDS', 'AT LEAST 2 MIN A DAY', 'FIRST DECK', 'Pitch to investors', '20 words · made for you']) expect(box().getByText(text)).toBeOnTheScreen();
    expect(box().queryByText('ارائه به سرمایه‌گذاران')).toBeNull();
    expect(button('Show the plan')).toBeOnTheScreen();
    expect(button('Let’s practice your first deck')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('switch', { name: 'Translation, off' }));
    for (const text of [fa('onboarding.plan.title', { goal: '1,000' }), fa('onboarding.plan.decks'), fa('onboarding.plan.words'), fa('onboarding.plan.minutes', { minutes: '2' }), fa('onboarding.plan.firstDeck'), 'ارائه به سرمایه‌گذاران', fa('onboarding.plan.firstDeckLine', { words: fa('common.words_other', { count: '20' }) })]) expect(box().getByText(text)).toBeOnTheScreen();
    for (const text of ['Pitch to investors', 'Grow your English to C2.', 'انگلیسی‌ات را به C2 برسان.', 'FIRST DECK', 'Your next 1,000 words']) expect(box().queryByText(text)).toBeNull(); // 2026-12-14: no goal sentence, in either language
    expect(button(fa('onboarding.plan.show'))).toBeOnTheScreen();
    expect(button(fa('onboarding.plan.practice'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Show the plan' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Let’s practice your first deck' })).toBeNull();
  });

  test('the plan pop-up: its title, its deck names and its button are one line in the switch’s language', async () => {
    await toMaking();
    ready({ state: 'ready', steps: steps(5) });
    await waitFor(() => expect(button('Show the plan')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('switch', { name: 'Translation, off' }));
    await fireEvent.press(button(fa('onboarding.plan.show')));
    const sheet = within(screen.getByTestId('plan-sheet'));
    expect(sheet.getByRole('header', { name: fa('onboarding.plan.sheetTitle') })).toBeOnTheScreen();
    for (const text of ['ارائه به سرمایه‌گذاران', 'غذا و رستوران', fa('onboarding.plan.title', { goal: '1,000' })]) expect(sheet.getByText(text)).toBeOnTheScreen(); // 2026-12-14: the title, not the goal sentence
    for (const text of ['Pitch to investors', 'Food and eating out', 'Your plan', 'Grow your English to C2.', 'انگلیسی‌ات را به C2 برسان.']) expect(sheet.queryByText(text)).toBeNull();
    expect(sheet.getByRole('button', { name: fa('onboarding.plan.practice') })).toBeOnTheScreen();
  });

  test('"Try again" after a failed plan follows the switch too', async () => {
    mockApi.fetchPlanStatus.mockReset().mockResolvedValue({ state: 'failed', steps: steps(1) });
    await render(<KaiScreen />);
    await waitFor(() => expect(kaiSays('I’ll help you learn English words. What’s your name?')).toBeOnTheScreen());
    await fireEvent.press(screen.getByRole('switch', { name: 'Translation, off' }));
    await send('Hamid');
    await waitFor(() => expect(kaiSays('What do you do?')).toBeOnTheScreen());
    await send('Founder');
    await waitFor(() => expect(button('FA Speak like a native')).toBeOnTheScreen());
    expect(screen.queryByRole('button', { name: 'Speak like a native' })).toBeNull(); // a tap option is one line
    expect(screen.getByText(fa('chat.options.hint'))).toBeOnTheScreen(); // the hint under the options
    await fireEvent.press(button('FA Speak like a native'));
    await waitFor(() => expect(button('دوباره امتحان کن')).toBeOnTheScreen());
  });

  test('the pieces alone: steps and box read the language around them; a language we have no texts for is English', async () => {
    await render(<TextLanguage value="fa"><PlanSteps steps={steps(3)} /></TextLanguage>);
    expect(screen.getByText(fa('onboarding.plan.making'))).toBeOnTheScreen();
    expect(screen.queryByText('MAKING YOUR PLAN')).toBeNull();
    expect(chatTextLanguage(true, { code: 'fa', name: 'Persian' }, { code: 'en', name: 'English' })).toBe('fa');
    expect(chatTextLanguage(false, { code: 'fa', name: 'Persian' }, { code: 'en', name: 'English' })).toBe('en');
    expect(chatTextLanguage(false, { code: 'fa', name: 'Persian' }, { code: 'es', name: 'Spanish' })).toBe('es');
    expect(chatTextLanguage(true, { code: null, name: 'Klingon' }, { code: 'en', name: 'English' })).toBe('en');
    // A typed language with app texts (2026-12-09).
    expect(chatTextLanguage(true, { code: null, name: 'Hebrew' }, { code: 'en', name: 'English' })).toBe('he');
    expect(chatTextLanguage(true, { code: null, name: 'Traditional Chinese' }, { code: 'en', name: 'English' })).toBe('zh-Hant');
  });

  test('the plan in one language: names and sentence by the switch; a plan from an older server keeps its one sentence', async () => {
    const on = planInOneLanguage(plan, true), off = planInOneLanguage(plan, false);
    expect(on.decks.map((d) => [d.title, d.titleTranslation])).toEqual([['ارائه به سرمایه‌گذاران', null], ['غذا و رستوران', null]]);
    expect(off.decks.map((d) => [d.title, d.titleTranslation])).toEqual([['Pitch to investors', null], ['Food and eating out', null]]);
    expect([on.sentence, off.sentence]).toEqual(['انگلیسی‌ات را به C2 برسان.', 'Grow your English to C2.']);
    expect(planInOneLanguage({ ...plan, sentenceIn: undefined }, true).sentence).toBe('Grow your English to C2.');
    expect(planInOneLanguage({ ...plan, decks: [deck(0, { title: 'Travel' })] }, true).decks[0]!.title).toBe('Travel'); // no translation yet: the learned language
    await render(<PlanBox plan={plan} showTranslation onShowPlan={jest.fn()} />);
    expect(screen.getByText('ارائه به سرمایه‌گذاران')).toBeOnTheScreen();
    expect(screen.queryByText('Pitch to investors')).toBeNull(); // one line, never the name twice
  });
});

describe('part 8: the goal question', () => {
  test('the goal answer Kai read is saved with the other answers', async () => {
    await toMaking();
    expect(mockApi.saveChat).toHaveBeenLastCalledWith({ name: 'Hamid', occupation: 'Founder', goal: 'Speak like a native', firstWords: 'Pitch to investors' });
    expect(chatBody('Maya', { goal: 'Talk with clients' })).toEqual({ name: 'Maya', goal: 'Talk with clients' });
  });

  // Replaces "the server cannot ask: Kai asks its two own questions" and "Kai's own questions: the job first, then
  // what first, then enough" (onboarding-kai-plan.test.tsx): the goal question is now always asked.
  test('the server cannot ask: Kai asks its own questions (job, goal, what first), and the plan is still made', async () => {
    mockApi.kaiOnboarding.mockReset().mockRejectedValue(new Error('down'));
    mockApi.fetchPlanStatus.mockReset().mockResolvedValue({ state: 'ready', steps: steps(5) });
    await render(<KaiScreen />);
    await waitFor(() => expect(kaiSays('I’ll help you learn English words. What’s your name?')).toBeOnTheScreen());
    await send('Maya');
    await waitFor(() => expect(kaiSays('What do you do? Your job, or what you study 💼')).toBeOnTheScreen());
    await send('Nurse');
    await waitFor(() => expect(kaiSays('What do you want to reach in the next 3 to 6 months? 🎯')).toBeOnTheScreen());
    await send('Talk to my patients');
    await waitFor(() => expect(kaiSays('What do you want to learn first? ✏️')).toBeOnTheScreen());
    await send('no');
    await waitFor(() => expect(screen.getByTestId('plan-box')).toBeOnTheScreen());
    expect(mockApi.saveChat).toHaveBeenLastCalledWith({ name: 'Maya', occupation: 'Nurse', goal: 'Talk to my patients' }); // "no" skipped the last one
  });

  test('Kai’s own questions: the job first, the goal second, then what first, then enough', () => {
    const turn = [{ from: 'kai' as const, text: 'q' }, { from: 'user' as const, text: 'a' }];
    expect(nextBuiltIn([], [])).toBe('askJob');
    expect(nextBuiltIn(turn, ['askJob'])).toBe('askGoal');
    expect(nextBuiltIn(turn, [])).toBe('askGoal'); // the server asked the first one, then went down
    expect(nextBuiltIn([...turn, ...turn], [])).toBe('askFirst'); // the server already asked the goal question (always its second)
    expect(nextBuiltIn([...turn, ...turn], ['askJob', 'askGoal'])).toBe('askFirst');
    expect(nextBuiltIn([...turn, ...turn, ...turn], ['askJob', 'askGoal', 'askFirst'])).toBeNull();
    expect(nextBuiltIn([...turn, ...turn, ...turn, ...turn], [])).toBeNull(); // four answers are enough
    expect(withBuiltInAnswer({}, 'askGoal', ' Talk to my patients ')).toEqual({ goal: 'Talk to my patients' });
    expect(withBuiltInAnswer({ occupation: 'Nurse' }, 'askGoal', 'skip')).toEqual({ occupation: 'Nurse' });
  });
});
