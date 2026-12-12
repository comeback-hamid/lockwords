import { createApi } from '@/api/client';
import type { Track } from '@/analytics';

// The api client is the one place that calls the server, so it is where most events are sent from
// (openspec b18-posthog). Each call below sends the right event to a fake tracker. No text of the learner goes out.
const json = (body: unknown, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
type Seen = [event: string, props?: Record<string, unknown>];
function apiWith(answer: (req: Request, path: string) => Response | Promise<Response>) {
  const events: Seen[] = [];
  const people: Record<string, unknown>[] = [];
  const track = ((event: string, props?: Record<string, unknown>) => void events.push(props === undefined ? [event] : [event, props])) as Track;
  const fetchMock = jest.fn(async (req: Request) => answer(req, new URL(req.url).pathname));
  const api = createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: fetchMock as unknown as typeof fetch, deckPollMs: 1, analytics: { track, person: (p) => void people.push(p) } });
  return { api, events, people, named: (name: string) => events.filter(([event]) => event === name) };
}
const CARD = { id: 'c1', deckId: 'd1', deckTopic: 'Food', word: 'apple', translation: 'سیب', example: 'An apple.', exampleTranslation: 'یک سیب.', stage: 0, canUseIt: false };
const CHECK = { id: 'k1', cardId: 'c1', type: 'gap', prompt: 'An ___.', options: ['apple', 'pear'], answer: 0, optionsIn: 'target' };
const ROUND = { items: [{ kind: 'card', card: CARD }, { kind: 'card', card: { ...CARD, id: 'c2', stage: 2 } }, { kind: 'check', check: CHECK, card: CARD }], canLearnMore: false, canContinue: true, newWordsDone: false, wordsMaking: false, cards: [] };
const TURN = { userMessage: null, messages: [], options: [], action: null };
const PROFILE = { learningLanguage: 'es', nativeLanguage: 'fa', level: 'beginner', knownWords: 300, cefr: 'A1', goal: 'other', goalOther: 'my own secret reason', interests: [], exam: null, wordsPerDay: 10 } as const;

test('with no tracker the client works as before', async () => {
  const api = createApi({ baseUrl: 'http://api.test', getToken: async () => 'tok', fetch: (async () => json({ id: 'c1', stage: 1, known: false, hard: false, backInDays: 1, again: false })) as unknown as typeof fetch });
  await expect(api.swipeCard('c1', 'got_it')).resolves.toMatchObject({ stage: 1 });
});

test('a swipe: direction and the stage after it', async () => {
  const { api, events } = apiWith(() => json({ id: 'c1', stage: 1, planted: true, known: false, hard: false, backInDays: 1, again: false }));
  await api.swipeCard('c1', 'got_it');
  expect(events).toEqual([['card_swiped', { card_id: 'c1', direction: 'got_it', stage: 1, again: false, replaced: false }]]);
});

test('a Too easy swipe of an old word that was replaced', async () => {
  const { api, events } = apiWith(() => json({ id: 'c1', stage: 5, known: true, hard: false, backInDays: null, again: false, replacement: { id: 'c9', deckId: 'd1', word: 'pear' } }));
  await api.swipeCard('c1', 'too_easy');
  expect(events[0]).toEqual(['card_swiped', { card_id: 'c1', direction: 'too_easy', stage: 5, again: false, replaced: true }]);
});

test('a swipe the server refused is a server error, not a swipe', async () => {
  const { api, events } = apiWith(() => json({ error: 'not_due' }, 409));
  await expect(api.swipeCard('c1', 'hard')).rejects.toThrow();
  expect(events).toEqual([['server_error', { status: 409, route: '/v1/cards/:id/swipe', method: 'POST' }]]);
});

test('a call that never reached the server is a network error', async () => {
  const { api, events } = apiWith(() => Promise.reject(new TypeError('Network request failed')));
  await expect(api.fetchSummary()).rejects.toThrow();
  expect(events).toEqual([['network_error', { route: '/v1/review/summary', method: 'GET' }]]);
});

test('no plan yet (404) is an answer, not an error', async () => {
  const { api, events } = apiWith(() => json({ error: 'no_plan' }, 404));
  expect(await api.fetchPlan()).toBeNull();
  expect(events).toEqual([]);
});

test('undo', async () => {
  const { api, events } = apiWith(() => json({ card: CARD }));
  await api.undoSwipe();
  expect(events).toEqual([['swipe_undone', { card_id: 'c1' }]]);
});

test('a practice answer: right, wrong, skipped, typed', async () => {
  const { api, events } = apiWith((req) => json(req.url.includes('/k2/') ? { correct: false, stage: 1 } : req.url.includes('/k3/') ? { stage: 1 } : { correct: true, stage: 2 }));
  await api.answerCheck('k1', 0);
  await api.answerCheck('k2', 1);
  await api.answerCheck('k3', null);
  await api.answerCheck('k4', null, 'apple');
  expect(events).toEqual([
    ['check_answered', { check_id: 'k1', result: 'right', stage: 2, typed: false }],
    ['check_answered', { check_id: 'k2', result: 'wrong', stage: 1, typed: false }],
    ['check_answered', { check_id: 'k3', result: 'skip', stage: 1, typed: false }],
    ['check_answered', { check_id: 'k4', result: 'right', stage: 2, typed: true }],
  ]);
  expect(JSON.stringify(events)).not.toContain('apple');
});

test('rounds: today’s, the next one, five more', async () => {
  const { api, events } = apiWith(() => json(ROUND));
  await api.fetchRoundItems();
  await api.nextRound();
  await api.learnMore(5);
  const counts = { items: 3, cards: 2, checks: 1, new_cards: 1, can_continue: true };
  expect(events).toEqual([
    ['round_fetched', { source: 'today', ...counts }],
    ['round_fetched', { source: 'next', ...counts }],
    ['round_fetched', { source: 'more', ...counts }],
  ]);
});

test('Kai: a message from the tab, from a question of the app, about a card, in Kai’s message; the text is never sent', async () => {
  const { api, events } = apiWith(() => json(TURN));
  await api.sendKaiMessage('my private words');
  await api.sendKaiAsked('negotiate', 'add_word');
  await api.sendKaiAboutCard('what is this', 'c1');
  await api.sendKaiMessage('yes', 'n1');
  expect(events).toEqual([
    ['kai_message_sent', { where: 'tab', ok: true, error: null }],
    ['kai_message_sent', { where: 'add_word', ok: true, error: null }],
    ['kai_message_sent', { where: 'card', ok: true, error: null, card_id: 'c1' }],
    ['kai_message_sent', { where: 'notice', ok: true, error: null }],
  ]);
});

test('Kai: a message that was refused says why', async () => {
  const { api, named } = apiWith(() => json({ error: 'too_many_messages' }, 429));
  await api.sendKaiMessage('hi');
  expect(named('kai_message_sent')).toEqual([['kai_message_sent', { where: 'tab', ok: false, error: 'too_many_messages' }]]);
});

test('Kai: a turn that starts a plan change', async () => {
  const { api, named } = apiWith(() => json({ ...TURN, messages: [{ id: 'm1', from: 'kai', text: 'ok', translation: null, createdAt: 'x', planChange: { id: 'p1', state: 'working', told: false } }] }));
  await api.sendKaiMessage('easier please');
  expect(named('plan_change_started')).toEqual([['plan_change_started', { change_id: 'p1', source: 'kai' }]]);
});

test('Kai: the tab was opened, the opener of the day, the translation switch', async () => {
  const { api, events } = apiWith((_req, path) => (path === '/v1/kai/opener' ? json({ opener: { id: 'o1', kind: 'quiz', day: '2026-12-09', answered: false }, messages: [], removed: [] }) : json({})));
  await api.kaiTabOpened();
  await api.fetchKaiOpener();
  await api.setKaiTranslation(false);
  expect(events).toEqual([['kai_tab_opened'], ['kai_opener_loaded', { kind: 'quiz', answered: false }], ['kai_translation_set', { on: false }]]);
});

test('Kai’s message: shown, answered; a yes that starts a plan change', async () => {
  // b20-level-fit: the shown event says which message it was (kind, first_round), from the message the app read.
  const { api, events } = apiWith((_req, path) =>
    path.endsWith('/seen') ? json({}) : path === '/v1/kai/notice' ? json({ notice: { id: 'n1', kind: 'hard', step: 1, part: 'ask', lines: [] } }) : json({ lines: [], planChange: { id: 'p1', state: 'working' } }),
  );
  await api.fetchKaiNotice();
  await api.seenKaiNotice('n1');
  await api.replyKaiNotice('n1', 'yes', 'Yes please');
  expect(events).toEqual([
    ['kai_notice_shown', { notice_id: 'n1', kind: 'hard', first_round: false }],
    ['kai_notice_answered', { notice_id: 'n1', answer: 'yes' }],
    ['plan_change_started', { change_id: 'p1', source: 'notice' }],
  ]);
});

test('a plan change that ended is said once', async () => {
  let state = 'working';
  const { api, events } = apiWith(() => json({ state }));
  await api.fetchPlanChange('p1');
  state = 'done';
  await api.fetchPlanChange('p1');
  await api.fetchPlanChange('p1');
  expect(events).toEqual([['plan_change_finished', { change_id: 'p1', state: 'done' }]]);
});

test('a deck: asked, ready with its seconds; the topic is never sent', async () => {
  const deck = { id: 'd7', topic: 'my secret hobby', title: 'Hobby', reason: '', cefr: 'A2', wordCount: 20, status: 'proposed', cards: [] };
  const { api, events } = apiWith((req, path) => (path === '/v1/decks' ? json(deck) : json({ ...deck, status: req.method === 'POST' ? 'generating' : 'ready' })));
  await api.proposeDeck('my secret hobby');
  await api.generateDeck('d7');
  expect(events).toEqual([['deck_asked', { deck_id: 'd7' }], ['deck_ready', { deck_id: 'd7', word_count: 20, seconds: expect.any(Number) }]]);
  expect(JSON.stringify(events)).not.toContain('secret');
});

test('a deck that could not be made', async () => {
  const { api, named } = apiWith(() => json({ id: 'd7', status: 'proposed', wordCount: 0, cards: [] }));
  await expect(api.generateDeck('d7')).rejects.toThrow();
  expect(named('deck_failed')).toEqual([['deck_failed', { deck_id: 'd7', seconds: expect.any(Number) }]]);
});

test('a deck’s pictures are done', async () => {
  const { api, events } = apiWith(() => json({ id: 'd7', picturesStatus: 'ready', picturesReady: 12 }));
  await api.waitForPictures('d7');
  expect(events).toEqual([['deck_pictures_done', { deck_id: 'd7', status: 'ready', pictures: 12, seconds: expect.any(Number) }]]);
});

test('a word added from Kai; all words of a line', async () => {
  const { api, events } = apiWith((_req, path) =>
    path.endsWith('/add-word') ? json({ deckId: 'd1', deckTitle: 'Random', count: 3, already: false }) : json({ words: [{ word: 'a', deckId: 'd1', deckTitle: 'R', count: 4, already: false }, { word: 'b', deckId: 'd1', deckTitle: 'R', count: 4, already: true }] }),
  );
  await api.addKaiWord('m1');
  await api.addKaiWords('m2');
  expect(events).toEqual([
    ['word_added', { source: 'kai', count: 1, already: 0, deck_id: 'd1' }],
    ['word_added', { source: 'kai', count: 2, already: 1, deck_id: 'd1' }],
  ]);
});

test('the word test: started, finished with the level', async () => {
  const { api, events } = apiWith((_req, path) => (path === '/v1/word-test' ? json({ language: 'es', pages: [] }) : json({ words: 1200, outOf: 5000, plus: false, cefr: 'A2', startingFresh: false, reliable: true, fakesTicked: 1 })));
  await api.fetchWordTest('es');
  await api.fetchEstimate('es', { A: ['x'], B: [] });
  expect(events).toEqual([
    ['word_test_started', { language: 'es' }],
    ['word_test_finished', { cefr: 'A2', known_words: 1200, out_of: 5000, reliable: true, starting_fresh: false, fakes_ticked: 1 }],
  ]);
});

test('the profile of onboarding: the event and the person, without the typed goal', async () => {
  const { api, events, people } = apiWith(() => json(PROFILE));
  await api.saveProfile({ ...PROFILE, interests: [] });
  const facts = { learning_language: 'es', native_language: 'fa', level: 'beginner', cefr: 'A1', goal: 'other', daily_minutes: 4 }; // b20: the daily minimum replaced words a day
  expect(events).toEqual([['profile_saved', { ...facts, known_words: 300, exam: null }]]);
  expect(people).toEqual([facts]);
  expect(JSON.stringify([events, people])).not.toContain('secret');
});

test('a language typed in the Other box is the learner’s own text: it goes as "other"', async () => {
  const { api, events, people } = apiWith(() => json(PROFILE));
  await api.saveProfile({ ...PROFILE, interests: [], learningLanguage: 'My village dialect', nativeLanguage: 'zh-Hant' });
  expect(events[0]![1]).toMatchObject({ learning_language: 'other', native_language: 'zh-Hant' });
  expect(people[0]).toMatchObject({ learning_language: 'other', native_language: 'zh-Hant' });
});

test('the profile read at app start keeps the person up to date, without the name', async () => {
  const { api, events, people } = apiWith(() => json({ learningLanguage: 'es', nativeLanguage: 'fa', learningName: 'Spanish', nativeName: 'Persian', level: 'beginner', cefr: 'A1', goal: 'travel', goalOther: null, exam: null, wordsPerDay: 15, dailyMinutes: 3, appLanguage: 'native', name: 'Hamid', occupation: 'Founder', targetDate: null, targetNote: null }));
  await api.fetchProfile();
  expect(events).toEqual([]);
  expect(people).toEqual([{ learning_language: 'es', native_language: 'fa', level: 'beginner', cefr: 'A1', goal: 'travel', daily_minutes: 3, app_language_choice: 'native' }]);
});

test('Kai’s onboarding questions: the turn number only', async () => {
  const { api, events } = apiWith(() => json({ done: true, lines: [], answers: { occupation: 'nurse' } }));
  await api.kaiOnboarding([{ from: 'kai', text: 'What do you do?' }, { from: 'user', text: 'I am a nurse' }] as never);
  expect(events).toEqual([['onboarding_kai_turn', { turn: 2, done: true }]]);
});

test('the plan: started, then made, with the seconds it took', async () => {
  let state = 'making';
  const { api, events } = apiWith(() => json({ state, steps: [] }));
  await api.startPlan();
  await api.fetchPlanStatus();
  state = 'ready';
  await api.fetchPlanStatus();
  await api.fetchPlanStatus(); // read again later: not a second plan
  expect(events).toEqual([['plan_started'], ['plan_made', { seconds: expect.any(Number) }]]);
});

test('the plan: failed', async () => {
  let state = 'making';
  const { api, events } = apiWith(() => json({ state, steps: [] }));
  await api.startPlan();
  state = 'failed';
  await api.fetchPlanStatus();
  expect(events).toEqual([['plan_started'], ['plan_failed', { seconds: expect.any(Number) }]]);
});

test('the plan: a new order, a deck taken out', async () => {
  const { api, events } = apiWith(() => json({ decks: [] }));
  await api.savePlanOrder(['d1', 'd2', 'd3']);
  await api.removePlanDeck('d2');
  expect(events).toEqual([['plan_order_saved', { decks: 3 }], ['plan_deck_removed', { deck_id: 'd2' }]]);
});

test('Profile: practice time (b20, was words a day), app language', async () => {
  const { api, events, people } = apiWith(() => json({}));
  await api.saveDailyMinutes(2);
  await api.saveAppLanguage('target');
  expect(events).toEqual([['practice_minutes_set', { daily_minutes: 2 }], ['app_language_set', { choice: 'target' }]]);
  expect(people).toEqual([{ daily_minutes: 2 }, { app_language_choice: 'target' }]);
});

test('the widget: found on the phone, its card closed', async () => {
  const { api, events, people } = apiWith(() => json(null, 204));
  await api.widgetAdded(['lock']);
  await api.closeWidgetCard();
  expect(events).toEqual([['widget_added', { lock: true, home: false }], ['widget_card_closed']]);
  expect(people).toEqual([{ has_widget: true }]);
});

test('words: removed, brought back; a deck removed', async () => {
  const { api, events } = apiWith((req) => (req.method === 'DELETE' ? json(null, 204) : json({})));
  await api.removeCard('c1');
  await api.restoreCard('c1');
  await api.removeDeck('d1');
  expect(events).toEqual([['card_removed', { card_id: 'c1' }], ['card_restored', { card_id: 'c1' }], ['deck_removed', { deck_id: 'd1' }]]);
});

test('Make a sentence and a question about a word: the ids and the result, never the sentence', async () => {
  const { api, events } = apiWith((_req, path) => (path.endsWith('/use-it') ? json({ good: true, lines: ['Nice!'], followUp: null, movedUp: true, stage: 3 }) : json({ lines: ['It means…'] })));
  await api.useIt('c1', 'I eat a private apple');
  await api.askAboutWord('c1', 'why private?');
  expect(events).toEqual([['sentence_made', { card_id: 'c1', good: true, moved_up: true, stage: 3 }], ['word_question_asked', { card_id: 'c1' }]]);
  expect(JSON.stringify(events)).not.toContain('private');
});

test('delete account', async () => {
  const { api, events } = apiWith(() => json(null, 204));
  await api.deleteMe();
  expect(events).toEqual([['account_deleted']]);
});
