import { expect, test } from 'vitest';

import type { PlanChange } from '../../src/db/plan-changes.js';
import { changedLines, createKaiNotices, FIRST, firstLines, firstRoundOf, QUIET_MS, WINDOW, type NoticeRow, type NoticeStore, type Swipe } from '../../src/kai/notice.js';
import { ENGLISH_SCRIPT } from '../../src/kai/script.js';
import { readFitRequest } from '../../src/plan/fit.js';

// b20-level-fit (Hamid, 2026-12-12; design.md D4 to D8 and D12): Kai always speaks once after the first round (10
// swipes on new words), and only tells. Easy and hard start the deck-fit check at once; "about right" ('fit') does not.
// The 20-swipe notice starts the same check (easy at once, hard after a yes). No more "next 10 cards", no watching.
const T0 = new Date('2026-12-12T10:00:00Z');
const at = (i: number) => new Date(T0.getTime() + i * 1000);
const swipes = (tooEasy: number, hard: number, total = FIRST): Swipe[] => Array.from({ length: total }, (_, i) => ({ kind: i < tooEasy ? 'too_easy' : i < tooEasy + hard ? 'hard' : 'got_it', at: at(i + 1), word: `w${i + 1}` }));
const row = (over: Partial<NoticeRow>): NoticeRow => ({ id: 'n1', userId: 'u1', kind: 'easy', step: 1, state: 'open', countFrom: at(10), quietUntil: null, planChangeId: null, flow: 2, about: 'first_round', ...over });

test('the first round is the first 10 swipes on new words; its sign has the shares of 20; no sign = fit', () => {
  expect(FIRST).toBe(10);
  expect(firstRoundOf(swipes(4, 0, 9))).toBeNull();
  expect(firstRoundOf(swipes(4, 1))).toMatchObject({ kind: 'easy', countFrom: at(10) });
  expect(firstRoundOf(swipes(4, 2))!.kind).toBe('fit'); // easy needs at most 1 Hard
  expect(firstRoundOf(swipes(0, 5))!.kind).toBe('hard');
  expect(firstRoundOf(swipes(3, 4))!.kind).toBe('fit');
  // Only the first 10 count, never later ones.
  const later = [...swipes(0, 0), ...swipes(10, 0, 10).map((s, i) => ({ ...s, at: at(20 + i) }))];
  expect(firstRoundOf(later)).toMatchObject({ kind: 'fit', countFrom: at(10) });
  expect(firstRoundOf(later)!.window).toHaveLength(10);
});

test("Kai's first-round lines only tell: easy and hard with one casual button; fit also offers to change the plan", () => {
  const easy = firstLines('easy', ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  expect(easy.lines.map((l) => l.text)).toEqual([ENGLISH_SCRIPT.firstEasy]);
  expect(easy.options).toEqual([{ key: 'ok', text: 'Cool, I’ll keep swiping 👍' }]);
  expect(firstLines('hard', ENGLISH_SCRIPT, ENGLISH_SCRIPT).lines[0]!.text).toMatch(/That’s normal at the start/);
  const fit = firstLines('fit', ENGLISH_SCRIPT, ENGLISH_SCRIPT);
  expect(fit.lines[0]!.text).toBe('Congrats on your first practice! 🎉 The level of your cards looks right. If you have a question or want to change anything, I can help you change your plan.');
  expect(fit.options).toEqual([{ key: 'ok', text: 'Cool, I’ll keep swiping 👍' }, { key: 'plan', text: 'Change my plan' }]);
  // In the learned language, with the learner's own under it.
  const es = Object.fromEntries(Object.entries(ENGLISH_SCRIPT).map(([k, v]) => [k, `ES ${v}`]));
  expect(firstLines('fit', ENGLISH_SCRIPT, es).options[1]).toEqual({ key: 'plan', text: 'Change my plan', translation: 'ES Change my plan' });
});

test('the card of the check: easier and other words told apart, and "Your other next decks already fit you"', () => {
  const s = { added: [], harder: ['A'], changed: ['B', 'C'], removed: [], easier: ['B'], kept: 3 };
  expect(changedLines('easy', s, ENGLISH_SCRIPT)).toEqual(['Decks one step harder: **1**', 'Decks that are easier now: **1**', 'Decks with other words: **1**', 'Your other next decks already fit you.']);
  expect(changedLines('easy', { added: [], harder: [], changed: [], removed: [], easier: [], kept: 6 }, ENGLISH_SCRIPT)).toEqual([]);
  // A change from before (no easier, no kept) reads as it did.
  expect(changedLines('hard', { added: [], harder: [], changed: ['B'], removed: [] }, ENGLISH_SCRIPT)).toEqual(['Decks that are easier now: **1**']);
});

// ---- the service, with a store in memory ----
type Opened = { row: { kind: string; about: string; countFrom: Date; flow?: number }; change: { request: string; source: string } | null };
function setUp(o: { latest?: NoticeRow | null; first?: boolean; list?: Swipe[]; checks?: number; facts?: { canChange: number; limitReached?: true; working: boolean } | null; change?: PlanChange | null; deckFit?: boolean; now?: Date } = {}) {
  let latest = o.latest ?? null;
  const opened: Opened[] = [];
  const moves: { from: string; to: string; patch: object }[] = [];
  const started: string[] = [];
  const changes: { request: string; from?: string; source?: string }[] = [];
  const store: NoticeStore = {
    latest: async () => latest,
    get: async () => latest,
    swipes: async (_u, after) => (o.list ?? []).filter((s) => !after || s.at > after),
    open: async () => {},
    move: async (_id, from, to, patch) => {
      moves.push({ from, to, patch });
      if (latest) latest = { ...latest, state: to, ...(patch as Partial<NoticeRow>) };
      return true;
    },
    startChange: async (_row, request, _now, from, source) => (changes.push({ request, from, source }), 'c2'),
    hasFirstRound: async () => o.first ?? false,
    checks: async () => o.checks ?? 0,
    openWith: async (r, change) => {
      opened.push({ row: r, change });
      latest = { id: 'n1', userId: r.userId, kind: r.kind, step: 1, state: 'open', countFrom: r.countFrom, quietUntil: null, planChangeId: change ? 'c1' : null, flow: r.flow ?? 1, about: r.about };
      return { opened: true, changeId: change ? 'c1' : null };
    },
  };
  const facts = o.facts === undefined ? { canChange: 5, working: false } : o.facts;
  const planChanges = { facts: async () => (facts ? { goalWords: 100, decks: 8, titles: [], ...facts } : null), get: async () => o.change ?? null, start: async (id: string) => void started.push(id) };
  const notices = createKaiNotices({ store, planChanges, script: async () => ENGLISH_SCRIPT, languages: async () => ({ learningLanguage: 'en', nativeLanguage: 'en' }), deckFit: o.deckFit, now: () => o.now ?? at(100) });
  return { notices, opened, moves, started, changes, row: () => latest };
}

test('the first round is read once, when the app asks for Kai’s message or the 2 quick checks are answered', async () => {
  const quiet = setUp({ list: swipes(5, 0) });
  await quiet.notices.check('u1'); // a swipe: the checks are not in yet
  expect(quiet.opened).toEqual([]);
  const read = setUp({ list: swipes(5, 0) });
  await read.notices.check('u1', true);
  expect(read.opened).toHaveLength(1);
  const checked = setUp({ list: swipes(5, 0), checks: 2 });
  await checked.notices.check('u1');
  expect(checked.opened).toHaveLength(1);
  const nine = setUp({ list: swipes(5, 0, 9) });
  await nine.notices.check('u1', true);
  expect(nine.opened).toEqual([]);
  const done = setUp({ list: swipes(5, 0), first: true });
  await done.notices.check('u1', true);
  expect(done.opened).toEqual([]); // once
});

test('easy and hard first rounds start the deck-fit check at once on those 10 swipes; fit starts nothing', async () => {
  const easy = setUp({ list: swipes(5, 0) });
  await easy.notices.check('u1', true);
  expect(easy.opened[0]!.row).toEqual({ userId: 'u1', kind: 'easy', about: 'first_round', countFrom: at(10), flow: 2 });
  expect(easy.opened[0]!.change!.source).toBe('first_round');
  expect(readFitRequest(easy.opened[0]!.change!.request)).toEqual({ source: 'first_round', sign: 'easy', swipes: swipes(5, 0).map((s) => ({ word: s.word, swipe: s.kind })) });
  expect(easy.started).toEqual(['c1']);
  const hard = setUp({ list: swipes(0, 6) });
  await hard.notices.check('u1', true);
  expect(readFitRequest(hard.opened[0]!.change!.request)!.sign).toBe('hard');
  const fit = setUp({ list: swipes(2, 2) });
  await fit.notices.check('u1', true);
  expect(fit.opened[0]!.row.kind).toBe('fit');
  expect(fit.opened[0]!.change).toBeNull();
  expect(fit.started).toEqual([]);
});

test('no check when the learner’s own plan change runs, the daily limit is reached, or nothing can change: Kai only tells', async () => {
  for (const facts of [{ canChange: 5, working: true }, { canChange: 5, working: false, limitReached: true as const }, { canChange: 0, working: false }, null]) {
    const s = setUp({ list: swipes(5, 0), facts });
    await s.notices.check('u1', true);
    expect(s.opened[0]!.change).toBeNull();
    expect(s.started).toEqual([]);
  }
});

test('the first-round message starts no quiet time; seen with a check running, it waits for the card', async () => {
  const told = setUp({ latest: row({ kind: 'fit' }) });
  expect(await told.notices.seen('u1', 'n1')).toBe(true);
  expect(told.moves).toEqual([{ from: 'open', to: 'closed', patch: {} }]);
  const checking = setUp({ latest: row({ planChangeId: 'c1' }) });
  expect(await checking.notices.reply('u1', 'n1', 'ok')).toEqual({ lines: [] });
  expect(checking.moves).toEqual([{ from: 'open', to: 'changing', patch: { step: 2, flow: 2 } }]);
  // The check ended with every deck kept: the card says so, and seeing it starts no quiet time either.
  const kept: PlanChange = { id: 'c1', userId: 'u1', request: '{}', state: 'done', source: 'first_round', summary: { added: [], harder: [], changed: [], removed: [], easier: [], kept: 6 } };
  const ready = setUp({ latest: row({ step: 2, state: 'changing', planChangeId: 'c1' }), change: kept, first: true });
  const card = await ready.notices.current('u1', 3);
  expect(card).toMatchObject({ kind: 'easy', step: 2, part: 'changed', firstRound: true, lines: [{ text: ENGLISH_SCRIPT.fitNone }], changed: [], planChanged: { state: 'done', harder: 0, changed: 0, easier: 0, kept: 6 } });
  await ready.notices.seen('u1', 'n1');
  expect(ready.moves.at(-1)).toEqual({ from: 'ready', to: 'closed', patch: {} });
});

test('a check that changed decks: "I checked your next decks and changed only the ones that didn’t fit"', async () => {
  const done: PlanChange = { id: 'c1', userId: 'u1', request: '{}', state: 'done', source: 'notice', summary: { added: [], harder: ['A'], changed: [], removed: [], easier: [], kept: 5 } };
  const s = setUp({ latest: row({ about: 'swipes', step: 2, state: 'ready', planChangeId: 'c1' }), change: done, first: true });
  const card = await s.notices.current('u1', 2);
  expect(card).toMatchObject({ part: 'changed', lines: [{ text: ENGLISH_SCRIPT.fitChanged }], changed: ['Decks one step harder: **1**', 'Your other next decks already fit you.'], planChanged: { harder: 1, kept: 5 } });
  expect(card!.firstRound).toBeUndefined();
  await s.notices.seen('u1', 'n1');
  expect(s.moves.at(-1)).toEqual({ from: 'ready', to: 'closed', patch: { countFrom: at(100), quietUntil: new Date(at(100).getTime() + QUIET_MS) } });
});

test('which app sees what: flow 3 gets the fit message; flow 2 gets first-round easy and hard; flow 1 none', async () => {
  const three = setUp({ latest: row({ kind: 'fit' }), first: true });
  expect(await three.notices.current('u1', 3)).toMatchObject({ kind: 'fit', step: 1, part: 'tell', firstRound: true, options: [{ key: 'ok' }, { key: 'plan' }] });
  const twoFit = setUp({ latest: row({ kind: 'fit' }), first: true });
  expect(await twoFit.notices.current('u1', 2)).toBeNull();
  expect(twoFit.moves).toEqual([{ from: 'open', to: 'closed', patch: {} }]); // it does not wait for an app that cannot show it
  const twoEasy = setUp({ latest: row({ planChangeId: 'c1' }), first: true });
  expect(await twoEasy.notices.current('u1', 2)).toMatchObject({ kind: 'easy', part: 'tell', firstRound: true, lines: [{ text: ENGLISH_SCRIPT.firstEasy }], options: [{ key: 'ok' }] });
  const one = setUp({ latest: row({ planChangeId: 'c1' }), first: true });
  expect(await one.notices.current('u1', 1)).toBeNull();
  expect(one.moves).toEqual([{ from: 'open', to: 'changing', patch: { step: 2 } }]); // the check still changes the decks
});

test('typing to Kai with the message’s id: a fit message closes, with no quiet time', async () => {
  const s = setUp({ latest: row({ kind: 'fit' }), first: true });
  expect(await s.notices.said('u1', 'n1')).toBe(ENGLISH_SCRIPT.firstFit);
  await s.notices.typed('u1', 'n1');
  expect(s.moves).toEqual([{ from: 'open', to: 'closed', patch: {} }]);
});

test('the 20-swipe notice counts only after the first round; too easy tells and starts the check on those 20 swipes', async () => {
  const first = row({ state: 'closed', kind: 'fit', countFrom: at(10) });
  const list = [...swipes(0, 0), ...swipes(9, 0, WINDOW).map((s, i) => ({ ...s, at: at(11 + i), word: `n${i + 1}` }))];
  const s = setUp({ latest: first, first: true, list });
  await s.notices.check('u1');
  expect(s.opened[0]!.row).toEqual({ userId: 'u1', kind: 'easy', about: 'swipes', countFrom: at(30) });
  const fit = readFitRequest(s.opened[0]!.change!.request)!;
  expect(fit.source).toBe('notice');
  expect(fit.swipes.map((w) => w.word)).toEqual(list.slice(10).map((w) => w.word)); // never the first round's words
  expect(s.started).toEqual(['c1']);
  // Seen: it waits for the card.
  await s.notices.seen('u1', 'n1');
  expect(s.moves).toEqual([{ from: 'open', to: 'changing', patch: { step: 2, flow: 2 } }]);
});

test('too hard asks; yes starts the check and answers with the plan change; no changes nothing, quiet 7 days', async () => {
  const list = swipes(0, 12, WINDOW);
  const ask = row({ about: 'swipes', kind: 'hard', countFrom: at(20) });
  const yes = setUp({ latest: ask, first: true, list });
  expect(await yes.notices.current('u1', 2)).toMatchObject({ kind: 'hard', part: 'ask', lines: [{ text: ENGLISH_SCRIPT.noticeHardCheckAsk }] });
  expect(await yes.notices.reply('u1', 'n1', 'yes')).toEqual({ lines: [{ text: ENGLISH_SCRIPT.noticeHardCheckDone }], planChange: { id: 'c2', state: 'working' } });
  expect(yes.changes[0]!.from).toBe('open');
  expect(yes.changes[0]!.source).toBe('notice');
  expect(readFitRequest(yes.changes[0]!.request)).toMatchObject({ source: 'notice', sign: 'hard' });
  expect(readFitRequest(yes.changes[0]!.request)!.swipes).toHaveLength(20);
  expect(yes.started).toEqual(['c2']);
  const no = setUp({ latest: ask, first: true, list });
  expect(await no.notices.reply('u1', 'n1', 'no')).toEqual({ lines: [{ text: ENGLISH_SCRIPT.noticeHardNextKeep }] });
  expect(no.moves).toEqual([{ from: 'open', to: 'closed', patch: { countFrom: at(100), quietUntil: new Date(at(100).getTime() + QUIET_MS), flow: 2 } }]);
  expect(no.changes).toEqual([]);
  // A 20-swipe hard notice is opened with no check.
  const opens = setUp({ latest: row({ state: 'closed', kind: 'fit', countFrom: at(0) }), first: true, list });
  await opens.notices.check('u1');
  expect(opens.opened[0]).toMatchObject({ row: { kind: 'hard', about: 'swipes' }, change: null });
});

test('the switch DECK_FIT off: no first-round message and no new notice; nothing changes words', async () => {
  const first = setUp({ list: swipes(5, 0), deckFit: false });
  await first.notices.check('u1', true);
  const later = setUp({ latest: row({ state: 'closed', countFrom: at(0) }), first: true, list: swipes(12, 0, WINDOW), deckFit: false });
  await later.notices.check('u1', true);
  expect([...first.opened, ...later.opened]).toEqual([]);
});

test('a watch from before ends as before: quiet 7 days', async () => {
  const s = setUp({ latest: row({ about: 'swipes', state: 'watching', countFrom: at(0) }), first: true, list: swipes(4, 0, 10) });
  await s.notices.check('u1');
  expect(s.moves).toEqual([{ from: 'watching', to: 'closed', patch: { countFrom: at(100), quietUntil: new Date(at(100).getTime() + QUIET_MS) } }]);
});
