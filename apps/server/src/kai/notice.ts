import type { PlanChange } from '../db/plan-changes.js';
import type { ChangeSummary } from '../llm/change-plan.js';
import { fitRequest } from '../plan/fit.js';
import type { PlanChanges } from './plan-change.js';
import type { ScriptReader } from './script.js';

// Kai notices that the new words are too easy or too hard (docs/product.md 7.2 "Kai notices the level").
// Build 18 (Hamid, 2026-12-09, item 115: "only ask when the swipes clearly show it ... real data and enough of it"):
// the count is the learner's LAST 20 swipes on new words, never fewer. Too easy: 8 or more were Too easy and at most 2
// were Hard (Got it is the normal case and is never a sign). Too hard: 10 or more were Hard. Swipes older than 14 days
// and swipes made in a quiet time are not read. After Kai spoke, whatever the answer, Kai is quiet for 7 days.
// V3 batch 0 (Hamid, 2026-12-08): Kai speaks about the next 10 cards, and the plan never changes: step 2 (the plan
// change) is no longer started. Too easy: Kai tells and watches. Too hard: Kai asks first. While a notice is
// 'watching', the next cards are made easier or harder by the card picker (not here).
// The rows of step 2 and the words "window of 20" below are the round 2 and round 4 story, kept for rows made before.
// b20-level-fit (Hamid, 2026-12-12; design.md D4 to D8 and D12): no more swapping of the next 10 cards and no more
// watching. (1) After the first round (the first 10 swipes on new words) Kai always speaks once: easy, about right
// ('fit') or hard, and only tells. Easy and hard start the deck-fit check at once (src/plan/fit.ts). This row starts no
// quiet time. (2) The 20-swipe notice starts the same check: easy tells and starts it; hard asks, and a yes starts it.
// The check judges the next decks one by one and changes only those that do not fit. Started decks never change.
export const WINDOW = 20; // so many swipes on new words are needed, and looked at (batch 0 had 10, in fixed blocks)
export const EASY_MIN = 8; // so many of the 20 were Too easy ...
export const HARD_MAX_FOR_EASY = 2; // ... and at most so many were Hard: "some too easy, some hard" is not a clear sign
export const HARD_MIN = 10; // so many of the 20 were Hard
export const WATCH = 10; // rows from before b20-level-fit: after a yes Kai watched the next 10 new words
export const FIRST = 10; // b20-level-fit: the first round = the first 10 swipes on new words
export const MAX_AGE_MS = 14 * 86_400_000; // an older swipe says nothing about the words of today
export const QUIET_MS = 7 * 86_400_000;
// Round 4, flow 2 (docs/v2/round-4.md B2): the question of step 2 is opened at most this often without an answer.
export const MAX_SHOWS = 3;

export type Sign = 'easy' | 'hard';
export type Kind = Sign | 'fit'; // 'fit' = the first round looked right (first-round rows only)
export type Swipe = { kind: string; at: Date; word?: string; band?: string | null }; // a swipe on a new word (the card was at stage 0), oldest first
// step 1: open (Kai asks) → watching (the learner said yes) → closed. step 2: changing (the job runs) → ready (Kai tells) → closed.
// flow 2 (round 4): step 1 was opened by a flow-2 app, and step 2 starts as a question ('open') before 'changing'.
// `flow` and `shows` are left out by older callers: then flow 1, 0 shows.
export type NoticeRow = { id: string; userId: string; kind: Kind; step: 1 | 2; state: 'open' | 'watching' | 'changing' | 'ready' | 'closed'; countFrom: Date; quietUntil: Date | null; planChangeId: string | null; flow?: 1 | 2; shows?: number; about?: 'swipes' | 'first_round' };
export type Action = { do: 'nothing' } | { do: 'done'; countFrom: Date } | { do: 'ask'; kind: Sign; countFrom: Date } | { do: 'forget'; countFrom: Date };

const TOO_EASY = ['too_easy', 'known'];
// The sign of a window. The numbers are for 20 swipes; the watch looks at 10, with the same shares (4, 1 and 5).
export function signOf(window: Swipe[]): Sign | null {
  const share = window.length / WINDOW;
  const easy = window.filter((s) => TOO_EASY.includes(s.kind)).length;
  const hard = window.filter((s) => s.kind === 'hard').length;
  if (hard >= Math.ceil(HARD_MIN * share)) return 'hard';
  return easy >= Math.ceil(EASY_MIN * share) && hard <= Math.floor(HARD_MAX_FOR_EASY * share) ? 'easy' : null;
}

// What to do now. `latest`: the learner's newest notice row. `swipes`: their swipes on new words that count (see
// `since` in the service: after the row's `countFrom`, after its quiet time, and not older than 14 days).
export function decide(latest: NoticeRow | null, swipes: Swipe[], now: Date): Action {
  if (latest?.state === 'watching') {
    // The next 10 cards after the yes. The plan never changes (batch 0). Then the watch ends and Kai is quiet for 7
    // days, with the sign still there ('done') or gone ('forget').
    if (swipes.length < WATCH) return { do: 'nothing' };
    if (signOf(swipes.slice(0, WATCH)) === latest.kind) return { do: 'done', countFrom: swipes[WATCH - 1]!.at };
    return { do: 'forget', countFrom: swipes[WATCH - 1]!.at };
  }
  if (latest && latest.state !== 'closed') return { do: 'nothing' }; // Kai is asking, changing or telling
  if (latest?.quietUntil && now < latest.quietUntil) return { do: 'nothing' };
  // The last 20, and never fewer: the newest swipes always count, an older block never does alone.
  if (swipes.length < WINDOW) return { do: 'nothing' };
  const window = swipes.slice(-WINDOW);
  const kind = signOf(window);
  return kind ? { do: 'ask', kind, countFrom: window[WINDOW - 1]!.at } : { do: 'nothing' };
}

// b20-level-fit: the first round. null = fewer than 10 swipes on new words. The sign is read with the shares of 20
// (4 Too easy with at most 1 Hard, or 5 Hard); no sign = 'fit'. The 20-swipe notice counts only swipes after the 10th.
export function firstRoundOf(swipes: Swipe[]): { kind: Kind; countFrom: Date; window: Swipe[] } | null {
  if (swipes.length < FIRST) return null;
  const window = swipes.slice(0, FIRST);
  return { kind: signOf(window) ?? 'fit', countFrom: window[FIRST - 1]!.at, window };
}

// ---- Kai's lines: keys of the Kai script (src/kai/script.ts), in the learned language with the learner's own under it ----
export type Line = { text: string; translation?: string };
export type Option = { key: 'yes' | 'no' | 'ok' | 'plan'; text: string; translation?: string }; // plan: flow 3, 'fit' only
type Script = Record<string, string>;
const fill = (text: string, vars: Record<string, string | number> = {}) => text.replace(/\{([a-z]+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));
const line = (key: string, learning: Script, native: Script): Line => {
  const text = learning[key] ?? key;
  const under = native[key];
  return under && under !== text ? { text, translation: under } : { text };
};
const NAME = { easy: 'Easy', hard: 'Hard' } as const;

// What Kai says. Step 1: the question, its two options, and the answer to each. Step 2: one line; the app draws the card.
export function noticeLines(kind: Sign, step: 1 | 2, learning: Script, native: Script): { lines: Line[]; options?: Option[]; yes: Line[]; no: Line[] } {
  const k = NAME[kind];
  if (step === 2) return { lines: [line(`notice${k}Changed`, learning, native)], yes: [], no: [] };
  return {
    lines: [line(`notice${k}Ask`, learning, native)],
    options: [{ key: 'yes', ...line(`notice${k}Yes`, learning, native) }, { key: 'no', ...line('noticeNo', learning, native) }],
    yes: [line(`notice${k}Watch`, learning, native)],
    no: [line('noticeKeep', learning, native)],
  };
}
// Round 4, flow 2: what Kai says in each part. tell: step 1, one OK option. ask: step 2, yes or no. changed: one line.
export type Part = 'tell' | 'ask' | 'changed';
export function flow2Lines(kind: Sign, part: Part | 'failed', learning: Script, native: Script): { lines: Line[]; options?: Option[] } {
  const k = NAME[kind];
  // b20-level-fit (D12): step 1 speaks about the check of the next decks. Too easy tells, with a casual button (the
  // check runs already); too hard asks.
  if (part === 'tell' && kind === 'easy') return { lines: [line('noticeEasyCheck', learning, native)], options: [{ key: 'ok', ...line('noticeCool', learning, native) }] };
  if (part === 'tell') return { lines: [line('noticeHardCheckAsk', learning, native)], options: [{ key: 'yes', ...line('noticeHardCheckYes', learning, native) }, { key: 'no', ...line('noticeHardNextNo', learning, native) }] };
  if (part === 'ask') return { lines: [line(`notice${k}AskChange`, learning, native)], options: [{ key: 'yes', ...line('noticeChangeYes', learning, native) }, { key: 'no', ...line('noticeChangeNo', learning, native) }] };
  if (part === 'failed') return { lines: [line('noticeChangeFailed', learning, native)] };
  return { lines: [line(`notice${k}Changed`, learning, native)] };
}
// b20-level-fit: Kai's message after the first round. Only tells. Easy and hard: one casual button. Fit (flow 3):
// also "Change my plan", which the app sends to Kai's chat as the learner's text with the message's id.
export function firstLines(kind: Kind, learning: Script, native: Script): { lines: Line[]; options: Option[] } {
  const ok: Option = { key: 'ok', ...line('noticeCool', learning, native) };
  if (kind === 'fit') return { lines: [line('firstFit', learning, native)], options: [ok, { key: 'plan', ...line('noticePlanChange', learning, native) }] };
  return { lines: [line(kind === 'easy' ? 'firstEasy' : 'firstHard', learning, native)], options: [ok] };
}

// Something changed in a plan change's summary.
export const changedAny = (s: ChangeSummary) => s.added.length + s.harder.length + s.changed.length + s.removed.length > 0;
// The lines of the "What changed" card. After "too hard" the decks whose words changed are the easier ones; the deck-fit
// check says which ones were easier (`easier`) and how many it kept (`kept`): "Your other next decks already fit you."
export function changedLines(kind: Kind, summary: ChangeSummary, script: Script): string[] {
  const say = (key: string, vars: Record<string, string | number> = {}) => fill(script[key] ?? key, vars);
  const easier = summary.easier ? summary.easier.length : kind === 'hard' ? summary.changed.length : 0;
  const other = summary.changed.length - easier;
  return [
    ...summary.added.map((title) => say('noticeChangedAdded', { title })),
    ...(summary.harder.length ? [say('noticeChangedHarder', { count: summary.harder.length })] : []),
    ...(easier ? [say('noticeChangedEasier', { count: easier })] : []),
    ...(other ? [say('noticeChangedOther', { count: other })] : []),
    ...summary.removed.map((title) => say('noticeChangedRemoved', { title })),
    ...(summary.kept && changedAny(summary) ? [say('fitKept')] : []),
  ];
}

// What the plan-change job is asked for (src/llm/change-plan.ts reads it like a request from the chat).
export const REQUEST: Record<Sign, string> = {
  easy: 'The new words are too easy for this learner. Make every deck that is not started one step harder.',
  hard: 'The new words are too hard for this learner. Make every deck that is not started easier: use simpler, very common words.',
};

// ---- The service ----
export type NoticeStore = {
  latest(userId: string): Promise<NoticeRow | null>;
  get(userId: string, id: string): Promise<NoticeRow | null>; // null also for another learner's notice
  swipes(userId: string, after: Date | null): Promise<Swipe[]>; // swipes on new words that were not taken back, oldest first
  open(row: Pick<NoticeRow, 'userId' | 'kind' | 'countFrom'>, now: Date): Promise<void>; // step 1; nothing when the learner has a notice that is not closed
  // Moves a row from one state to another. false = it was not in that state (another call was first).
  move(id: string, from: NoticeRow['state'], to: NoticeRow['state'], patch: { countFrom?: Date; quietUntil?: Date | null; flow?: 1 | 2; step?: 1 | 2 }, now: Date): Promise<boolean>;
  // Step 2: closes the row (`from`: 'watching' in flow 1, the question 'open' in flow 2), makes the plan change and
  // the row that waits for it. null = the row was not in that state any more, or another plan change runs right now.
  startChange(row: NoticeRow, request: string, now: Date, from?: 'watching' | 'open', source?: 'kai' | 'notice'): Promise<string | null>;
  // Round 4, flow 2: closes the watching row and opens the question of step 2. false = it was not watching any more.
  askChange?(watching: NoticeRow, now: Date): Promise<boolean>;
  shown?(id: string, now: Date): Promise<void>; // flow 2: the question of step 2 was opened once more
  // b20-level-fit. Has the learner a first-round row (any state)? How many quick checks did they answer?
  hasFirstRound?(userId: string): Promise<boolean>;
  checks?(userId: string): Promise<number>; // quick checks answered or skipped in rounds (the day's `checked` lists)
  // Opens a step-1 row and, with `change`, the plan change of the deck-fit check, together. opened: false = the learner
  // has a live row. changeId: null = no check started (none asked for, or the learner's own plan change runs).
  openWith?(row: { userId: string; kind: Kind; about: 'swipes' | 'first_round'; countFrom: Date; flow?: 1 | 2 }, change: { request: string; source: 'first_round' | 'notice' } | null, now: Date): Promise<{ opened: boolean; changeId: string | null }>;
};
export type PlanChangedOut = { state: 'done' | 'failed'; added: string[]; harder: number; changed: number; removed: string[]; easier?: number; kept?: number };
export type NoticeOut = {
  id: string;
  kind: Kind;
  step: 1 | 2;
  lines: Line[];
  options?: Option[];
  changed?: string[]; // step 2: the lines of the "What changed" card, in the learned language
  changedTranslations?: string[]; // the same lines in the learner's own language; left out when it is the same language
  planChanged?: PlanChangedOut; // step 2: the same shape as in the Kai chat ('failed' only in flow 2); easier and kept: the deck-fit check
  part?: Part; // flow 2 only
  firstRound?: true; // b20-level-fit: Kai's message after the first round
};
export type ReplyKey = 'ok' | 'yes' | 'no';
export type Flow = 1 | 2 | 3; // 3 (b20-level-fit): flow 2 and the first-round 'fit' message with its option `plan`
export type KaiNotices = {
  check(userId: string, read?: boolean): Promise<void>; // after a swipe on a new word, and before every read (read = true)
  current(userId: string, flow?: Flow): Promise<NoticeOut | null>;
  answer(userId: string, id: string, key: 'yes' | 'no'): Promise<{ lines: Line[] } | 'not_found' | 'closed'>;
  seen(userId: string, id: string): Promise<boolean>; // false = no such notice
  // Round 4, flow 2: the buttons of the message chat.
  reply(userId: string, id: string, key: ReplyKey): Promise<{ lines: Line[]; planChange?: { id: string; state: 'working' } } | 'not_found' | 'closed'>;
  // Round 4 (B3): text typed in the message chat. `said`: what the open message says (for Kai's context); null = not
  // an open message of the learner. `typed`: after the chat turn; a question is then answered.
  said(userId: string, id: string): Promise<string | null>;
  typed(userId: string, id: string): Promise<void>;
};
export type NoticeDeps = {
  store: NoticeStore;
  planChanges?: Pick<PlanChanges, 'facts' | 'get' | 'start'>;
  script: ScriptReader;
  languages(userId: string): Promise<{ learningLanguage: string; nativeLanguage: string }>;
  // b20-level-fit, the rollback switch `DECK_FIT` (on unless set to false): off = no first-round message and no new
  // 20-swipe notice, so nothing changes words. Rows that are open go on.
  deckFit?: boolean;
  now?: () => Date;
};

export function createKaiNotices(deps: NoticeDeps): KaiNotices {
  const clock = () => (deps.now ? deps.now() : new Date());
  const deckFit = deps.deckFit ?? true;
  const quiet = (now: Date) => ({ countFrom: now, quietUntil: new Date(now.getTime() + QUIET_MS) });
  // A first-round row starts no quiet time (D7): its count stays at the 10th swipe.
  const rest = (row: NoticeRow, now: Date) => (row.about === 'first_round' ? {} : quiet(now));
  const scripts = async (userId: string) => {
    const l = await deps.languages(userId).catch(() => ({ learningLanguage: '', nativeLanguage: '' }));
    return Promise.all([deps.script(l.learningLanguage), deps.script(l.nativeLanguage)]);
  };
  // A step-1 hard row of the 20-swipe notice is a question (yes or no); every other step-1 row only tells.
  const asks = (row: NoticeRow) => row.step === 1 && row.kind === 'hard' && row.about !== 'first_round';

  // From when the swipes are read. Watching: the cards after the yes. Else: after the last notice and its quiet time,
  // and never older than 14 days (a first notice too: old swipes, of an older build or other words, say nothing).
  const since = (latest: NoticeRow | null, now: Date): Date => {
    if (latest?.state === 'watching') return latest.countFrom;
    return new Date(Math.max(now.getTime() - MAX_AGE_MS, latest?.countFrom.getTime() ?? 0, latest?.quietUntil?.getTime() ?? 0));
  };

  // The deck-fit check may start: the learner has a ready plan with a deck that can change, under the daily limit of
  // plan changes, and no change of their own runs. Else Kai only tells.
  const canCheck = async (userId: string) => {
    const facts = deps.planChanges ? await deps.planChanges.facts(userId).catch(() => null) : null;
    return !!facts && facts.canChange > 0 && !facts.limitReached && !facts.working;
  };
  const words = (window: Swipe[]) => window.map((s) => ({ word: s.word ?? '', swipe: s.kind, ...(s.band ? { band: s.band } : {}) })).filter((s) => s.word);

  async function check(userId: string, read = false): Promise<void> {
    const now = clock();
    const latest = await deps.store.latest(userId);
    if (latest?.state === 'changing') {
      // The plan change ended: Kai tells. It failed: the plan is as it was. Flow 2 tells that too; else Kai says nothing.
      const change: PlanChange | null = latest.planChangeId && deps.planChanges ? await deps.planChanges.get(userId, latest.planChangeId) : null;
      if (change?.state === 'done' || (latest.flow === 2 && change?.state === 'failed')) await deps.store.move(latest.id, 'changing', 'ready', {}, now);
      else if (change?.state !== 'working') await deps.store.move(latest.id, 'changing', 'closed', rest(latest, now), now);
      return;
    }
    if (deckFit && deps.store.hasFirstRound && deps.store.openWith && !(await deps.store.hasFirstRound(userId))) {
      // The first round is read once: 10 swipes on new words, and the app asks for Kai's message (the round end, the
      // Day 1 card) or the 2 quick checks of the first round are answered. Until then no 20-swipe notice either.
      const all = await deps.store.swipes(userId, null);
      const first = firstRoundOf(all);
      if (!first) return;
      if (!read && all.length < WINDOW && ((await deps.store.checks?.(userId)) ?? 0) < 2) return;
      const change = first.kind !== 'fit' && (await canCheck(userId)) ? { request: fitRequest({ source: 'first_round', sign: first.kind, swipes: words(first.window) }), source: 'first_round' as const } : null;
      const made = await deps.store.openWith({ userId, kind: first.kind, about: 'first_round', countFrom: first.countFrom, flow: 2 }, change, now);
      if (made.changeId) await deps.planChanges!.start(made.changeId);
      return;
    }
    const swipes = await deps.store.swipes(userId, since(latest, now));
    const action = decide(latest, swipes, now);
    if (action.do === 'ask' && deckFit) {
      // D12: too easy tells and starts the check now; too hard asks first.
      const window = swipes.slice(-WINDOW);
      const change = action.kind === 'easy' && deps.store.openWith && (await canCheck(userId)) ? { request: fitRequest({ source: 'notice', sign: 'easy', swipes: words(window) }), source: 'notice' as const } : null;
      if (deps.store.openWith) {
        const made = await deps.store.openWith({ userId, kind: action.kind, about: 'swipes', countFrom: action.countFrom }, change, now);
        if (made.changeId) await deps.planChanges!.start(made.changeId);
      } else await deps.store.open({ userId, kind: action.kind, countFrom: action.countFrom }, now);
    }
    // A watch from before b20-level-fit ended. Quiet for 7 days, with the sign still there or gone (build 18).
    if (action.do === 'done' || action.do === 'forget') await deps.store.move(latest!.id, 'watching', 'closed', quiet(now), now);
  }

  // A row that only tells was seen (or answered with OK, or the learner typed): with a check running, the row waits
  // for its card (step 2, 'changing'); without one, it closes.
  // `flow2`: a flow-2 (or 3) app acted, so a failed check is told too (see `check`).
  async function told(row: NoticeRow, now: Date, flow2 = true): Promise<boolean> {
    if (row.kind !== 'fit' && row.planChangeId) return deps.store.move(row.id, 'open', 'changing', { step: 2, ...(flow2 ? { flow: 2 as const } : {}) }, now);
    return deps.store.move(row.id, 'open', 'closed', rest(row, now), now);
  }

  // Yes to "too hard": the deck-fit check on the 20 swipes that made the sign.
  async function startCheck(row: NoticeRow, now: Date, learning: Script, native: Script) {
    const say = (k: string) => [line(k, learning, native)];
    if (await canCheck(row.userId)) {
      const window = (await deps.store.swipes(row.userId, null)).filter((s) => s.at <= row.countFrom).slice(-WINDOW);
      const changeId = await deps.store.startChange(row, fitRequest({ source: 'notice', sign: 'hard', swipes: words(window) }), now, 'open', 'notice');
      if (changeId) {
        await deps.planChanges!.start(changeId);
        return { lines: say('noticeHardCheckDone'), planChange: { id: changeId, state: 'working' as const } };
      }
    }
    return (await deps.store.move(row.id, 'open', 'closed', { ...quiet(now), flow: 2 }, now)) ? { lines: say('noticeNoChange') } : ('closed' as const);
  }

  // The card of a plan change: its lines, in both languages, and the shape of the Kai chat.
  async function card(userId: string, row: NoticeRow, learning: Script, native: Script) {
    const change = row.planChangeId && deps.planChanges ? await deps.planChanges.get(userId, row.planChangeId) : null;
    const summary = change?.summary ?? { added: [], harder: [], changed: [], removed: [] };
    const changed = changedLines(row.kind, summary, learning);
    const under = changedLines(row.kind, summary, native);
    const fit = !!change?.source && change.source !== 'kai'; // the deck-fit check (b20-level-fit)
    const planChanged: PlanChangedOut = { state: 'done', added: summary.added, harder: summary.harder.length, changed: summary.changed.length, removed: summary.removed, ...(summary.easier ? { easier: summary.easier.length } : {}), ...(summary.kept !== undefined ? { kept: summary.kept } : {}) };
    return { change, summary, changed, under, fit, planChanged };
  }

  // Flow 2 and 3 (round 4, b20-level-fit): tell, ask, or the card.
  async function current2(userId: string, row: NoticeRow): Promise<NoticeOut | null> {
    const now = clock();
    if (row.step === 2 && row.state === 'open' && (row.shows ?? 0) >= MAX_SHOWS) {
      await deps.store.move(row.id, 'open', 'closed', quiet(now), now); // opened 3 times, never answered: a no
      return null;
    }
    const [learning, native] = await scripts(userId);
    const first = row.about === 'first_round' ? { firstRound: true as const } : {};
    const base = { id: row.id, kind: row.kind, step: row.step, ...first };
    if (row.step === 1 && row.about === 'first_round') return { ...base, part: 'tell', ...firstLines(row.kind, learning, native) };
    const sign: Sign = row.kind === 'hard' ? 'hard' : 'easy';
    if (row.step === 1) return { ...base, part: asks(row) ? 'ask' : 'tell', ...flow2Lines(sign, 'tell', learning, native) };
    if (row.state === 'open') return { ...base, part: 'ask', ...flow2Lines(sign, 'ask', learning, native) };
    const { change, summary, changed, under, fit, planChanged } = await card(userId, row, learning, native);
    if (change?.state === 'failed') return { ...base, part: 'changed', ...flow2Lines(sign, 'failed', learning, native), planChanged: { state: 'failed', added: [], harder: 0, changed: 0, removed: [] } };
    const lines = fit ? [line(changedAny(summary) ? 'fitChanged' : 'fitNone', learning, native)] : flow2Lines(sign, 'changed', learning, native).lines;
    return { ...base, part: 'changed', lines, changed, ...(under.join('\n') !== changed.join('\n') ? { changedTranslations: under } : {}), planChanged };
  }

  return {
    check,
    async current(userId, flow = 1) {
      await check(userId, true);
      const row = await deps.store.latest(userId);
      if (!row || (row.state !== 'open' && row.state !== 'ready')) return null;
      const now = clock();
      // b20-level-fit: an app before flow 3 cannot show the 'fit' message, and one before flow 2 no first-round message
      // at all. Such a row is not shown and does not wait: a check that runs still changes the decks.
      if (row.about === 'first_round' && (flow === 1 || (flow === 2 && row.kind === 'fit'))) {
        if (row.state === 'open') await told(row, now, flow !== 1);
        else await deps.store.move(row.id, 'ready', 'closed', {}, now);
        return null;
      }
      if (flow !== 1) return current2(userId, row);
      if (row.flow === 2) return null; // a message of flow 2: an older app cannot show it
      const [learning, native] = await scripts(userId);
      const sign: Sign = row.kind === 'hard' ? 'hard' : 'easy';
      const said = noticeLines(sign, row.step, learning, native);
      const base = { id: row.id, kind: row.kind, step: row.step, lines: said.lines };
      if (row.step === 1) return { ...base, options: said.options };
      const { changed, under, planChanged } = await card(userId, row, learning, native);
      return { ...base, changed, ...(under.join('\n') !== changed.join('\n') ? { changedTranslations: under } : {}), planChanged };
    },
    async answer(userId, id, key) {
      // Flow 1 (apps before round 4). Yes: too hard starts the check; too easy has it running already. No: quiet 7 days.
      const row = await deps.store.get(userId, id);
      if (!row) return 'not_found';
      if (row.step !== 1 || row.state !== 'open') return 'closed';
      const now = clock();
      const [learning, native] = await scripts(userId);
      if (key === 'no') return (await deps.store.move(id, 'open', 'closed', quiet(now), now)) ? { lines: [line('noticeKeep', learning, native)] } : 'closed';
      if (asks(row)) {
        const r = await startCheck(row, now, learning, native);
        return r === 'closed' ? r : { lines: r.lines };
      }
      return (await told(row, now, false)) ? { lines: [line('noticeHardCheckDone', learning, native)] } : 'closed';
    },
    async seen(userId, id) {
      const row = await deps.store.get(userId, id);
      if (!row) return false;
      const now = clock();
      if (row.step === 2 && row.state === 'ready') await deps.store.move(id, 'ready', 'closed', rest(row, now), now); // seen twice: the second one changes nothing
      // Round 4, flow 2. Old apps send `seen` only for step 2 (the card), so these never reach them.
      if (row.step === 1 && row.state === 'open' && !asks(row)) await told(row, now);
      if (row.step === 2 && row.state === 'open' && row.flow === 2) await deps.store.shown?.(id, now);
      return true;
    },
    async reply(userId, id, key) {
      const row = await deps.store.get(userId, id);
      if (!row) return 'not_found';
      const now = clock();
      // D12, too hard: yes = the deck-fit check; no = nothing changes, quiet for 7 days.
      if (asks(row) && key !== 'ok') {
        if (row.state !== 'open') return 'closed';
        const [learning, native] = await scripts(userId);
        if (key === 'yes') return startCheck(row, now, learning, native);
        return (await deps.store.move(id, 'open', 'closed', { ...quiet(now), flow: 2 }, now)) ? { lines: [line('noticeHardNextKeep', learning, native)] } : 'closed';
      }
      if (key === 'ok') {
        // Too hard is a question (yes or no), and so is the old step-2 question. A message that only tells takes OK
        // also after it was seen (then nothing more happens).
        if (asks(row) || (row.step === 2 && row.state === 'open')) return 'closed';
        if (row.step === 1 && row.state === 'open') await told(row, now);
        return { lines: [] };
      }
      // Rows from before b20-level-fit: the question of step 2 (flow 2).
      if (row.step !== 2 || row.state !== 'open' || row.flow !== 2) return 'closed';
      const [learning, native] = await scripts(userId);
      const say = (k: string) => [line(k, learning, native)];
      if (key === 'no') return (await deps.store.move(id, 'open', 'closed', quiet(now), now)) ? { lines: say('noticeKeep') } : 'closed';
      const sign: Sign = row.kind === 'hard' ? 'hard' : 'easy';
      const changeId = (await canCheck(userId)) ? await deps.store.startChange(row, REQUEST[sign], now, 'open') : null;
      if (changeId) {
        await deps.planChanges!.start(changeId);
        return { lines: say('noticeChanging'), planChange: { id: changeId, state: 'working' } };
      }
      return (await deps.store.move(id, 'open', 'closed', quiet(now), now)) ? { lines: say('noticeNoChange') } : 'closed';
    },
    async said(userId, id) {
      const row = await deps.store.get(userId, id);
      if (!row || (row.state !== 'open' && row.state !== 'watching')) return null;
      if (row.step === 2 && row.flow !== 2) return null;
      const [learning] = await scripts(userId);
      const sign: Sign = row.kind === 'hard' ? 'hard' : 'easy';
      const said = row.about === 'first_round' ? firstLines(row.kind, learning, learning) : flow2Lines(sign, row.step === 1 ? 'tell' : 'ask', learning, learning);
      return said.lines.map((l) => l.text).join('\n');
    },
    async typed(userId, id) {
      const row = await deps.store.get(userId, id);
      if (!row) return;
      const now = clock();
      if (row.step === 1 && row.state === 'open') {
        // Too hard: the text is the answer, nothing changes. Any other message: as if seen (a 'fit' row closes).
        if (asks(row)) await deps.store.move(id, 'open', 'closed', { ...quiet(now), flow: 2 }, now);
        else await told(row, now);
      }
      if (row.step === 2 && row.state === 'open' && row.flow === 2) await deps.store.move(id, 'open', 'closed', quiet(now), now); // the text is the answer
    },
  };
}
