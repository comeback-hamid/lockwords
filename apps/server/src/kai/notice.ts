import type { PlanChange } from '../db/plan-changes.js';
import type { ChangeSummary } from '../llm/change-plan.js';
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
export const WINDOW = 20; // so many swipes on new words are needed, and looked at (batch 0 had 10, in fixed blocks)
export const EASY_MIN = 8; // so many of the 20 were Too easy ...
export const HARD_MAX_FOR_EASY = 2; // ... and at most so many were Hard: "some too easy, some hard" is not a clear sign
export const HARD_MIN = 10; // so many of the 20 were Hard
export const WATCH = 10; // after a yes Kai watches the next 10 new words
export const MAX_AGE_MS = 14 * 86_400_000; // an older swipe says nothing about the words of today
export const QUIET_MS = 7 * 86_400_000;
// Round 4, flow 2 (docs/v2/round-4.md B2): the question of step 2 is opened at most this often without an answer.
export const MAX_SHOWS = 3;

export type Kind = 'easy' | 'hard';
export type Swipe = { kind: string; at: Date }; // a swipe on a new word (the card was at stage 0), oldest first
// step 1: open (Kai asks) → watching (the learner said yes) → closed. step 2: changing (the job runs) → ready (Kai tells) → closed.
// flow 2 (round 4): step 1 was opened by a flow-2 app, and step 2 starts as a question ('open') before 'changing'.
// `flow` and `shows` are left out by older callers: then flow 1, 0 shows.
export type NoticeRow = { id: string; userId: string; kind: Kind; step: 1 | 2; state: 'open' | 'watching' | 'changing' | 'ready' | 'closed'; countFrom: Date; quietUntil: Date | null; planChangeId: string | null; flow?: 1 | 2; shows?: number };
export type Action = { do: 'nothing' } | { do: 'done'; countFrom: Date } | { do: 'ask'; kind: Kind; countFrom: Date } | { do: 'change'; kind: Kind } | { do: 'askChange'; kind: Kind } | { do: 'forget'; countFrom: Date };

const TOO_EASY = ['too_easy', 'known'];
// The sign of a window. The numbers are for 20 swipes; the watch looks at 10, with the same shares (4, 1 and 5).
export function signOf(window: Swipe[]): Kind | null {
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

// ---- Kai's lines: keys of the Kai script (src/kai/script.ts), in the learned language with the learner's own under it ----
export type Line = { text: string; translation?: string };
export type Option = { key: 'yes' | 'no' | 'ok'; text: string; translation?: string };
type Script = Record<string, string>;
const fill = (text: string, vars: Record<string, string | number> = {}) => text.replace(/\{([a-z]+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all));
const line = (key: string, learning: Script, native: Script): Line => {
  const text = learning[key] ?? key;
  const under = native[key];
  return under && under !== text ? { text, translation: under } : { text };
};
const NAME = { easy: 'Easy', hard: 'Hard' } as const;

// What Kai says. Step 1: the question, its two options, and the answer to each. Step 2: one line; the app draws the card.
export function noticeLines(kind: Kind, step: 1 | 2, learning: Script, native: Script): { lines: Line[]; options?: Option[]; yes: Line[]; no: Line[] } {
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
export function flow2Lines(kind: Kind, part: Part | 'failed', learning: Script, native: Script): { lines: Line[]; options?: Option[] } {
  const k = NAME[kind];
  // Batch 0: step 1 speaks about the next 10 cards. Too easy tells, with a casual button; too hard asks.
  if (part === 'tell' && kind === 'easy') return { lines: [line('noticeEasyNext', learning, native)], options: [{ key: 'ok', ...line('noticeCool', learning, native) }] };
  if (part === 'tell') return { lines: [line('noticeHardNextAsk', learning, native)], options: [{ key: 'yes', ...line('noticeHardNextYes', learning, native) }, { key: 'no', ...line('noticeHardNextNo', learning, native) }] };
  if (part === 'ask') return { lines: [line(`notice${k}AskChange`, learning, native)], options: [{ key: 'yes', ...line('noticeChangeYes', learning, native) }, { key: 'no', ...line('noticeChangeNo', learning, native) }] };
  if (part === 'failed') return { lines: [line('noticeChangeFailed', learning, native)] };
  return { lines: [line(`notice${k}Changed`, learning, native)] };
}
// The lines of the "What changed" card. After "too hard" the decks whose words changed are the easier ones.
export function changedLines(kind: Kind, summary: ChangeSummary, script: Script): string[] {
  const say = (key: string, vars: Record<string, string | number>) => fill(script[key] ?? key, vars);
  return [
    ...summary.added.map((title) => say('noticeChangedAdded', { title })),
    ...(summary.harder.length ? [say('noticeChangedHarder', { count: summary.harder.length })] : []),
    ...(summary.changed.length ? [say(kind === 'hard' ? 'noticeChangedEasier' : 'noticeChangedOther', { count: summary.changed.length })] : []),
    ...summary.removed.map((title) => say('noticeChangedRemoved', { title })),
  ];
}

// What the plan-change job is asked for (src/llm/change-plan.ts reads it like a request from the chat).
export const REQUEST: Record<Kind, string> = {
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
  move(id: string, from: NoticeRow['state'], to: NoticeRow['state'], patch: { countFrom?: Date; quietUntil?: Date | null; flow?: 1 | 2 }, now: Date): Promise<boolean>;
  // Step 2: closes the row (`from`: 'watching' in flow 1, the question 'open' in flow 2), makes the plan change and
  // the row that waits for it. null = the row was not in that state any more, or another plan change runs right now.
  startChange(row: NoticeRow, request: string, now: Date, from?: 'watching' | 'open'): Promise<string | null>;
  // Round 4, flow 2: closes the watching row and opens the question of step 2. false = it was not watching any more.
  askChange?(watching: NoticeRow, now: Date): Promise<boolean>;
  shown?(id: string, now: Date): Promise<void>; // flow 2: the question of step 2 was opened once more
};
export type NoticeOut = {
  id: string;
  kind: Kind;
  step: 1 | 2;
  lines: Line[];
  options?: Option[];
  changed?: string[]; // step 2: the lines of the "What changed" card, in the learned language
  changedTranslations?: string[]; // the same lines in the learner's own language; left out when it is the same language
  planChanged?: { state: 'done' | 'failed'; added: string[]; harder: number; changed: number; removed: string[] }; // step 2: the same shape as in the Kai chat ('failed' only in flow 2)
  part?: Part; // flow 2 only
};
export type ReplyKey = 'ok' | 'yes' | 'no';
export type KaiNotices = {
  check(userId: string): Promise<void>; // after a swipe on a new word, and before every read
  current(userId: string, flow?: 1 | 2): Promise<NoticeOut | null>;
  answer(userId: string, id: string, key: 'yes' | 'no'): Promise<{ lines: Line[] } | 'not_found' | 'closed'>;
  seen(userId: string, id: string): Promise<boolean>; // false = no such notice
  // Round 4, flow 2: the buttons of the message chat.
  reply(userId: string, id: string, key: ReplyKey): Promise<{ lines: Line[]; planChange?: { id: string; state: 'working' } } | 'not_found' | 'closed'>;
  // Round 4 (B3): text typed in the message chat. `said`: what the open message says (for Kai's context); null = not
  // an open message of the learner. `typed`: after the chat turn; a question of step 2 is then answered.
  said(userId: string, id: string): Promise<string | null>;
  typed(userId: string, id: string): Promise<void>;
};
export type NoticeDeps = {
  store: NoticeStore;
  planChanges?: Pick<PlanChanges, 'facts' | 'get' | 'start'>;
  script: ScriptReader;
  languages(userId: string): Promise<{ learningLanguage: string; nativeLanguage: string }>;
  // Batch 0 (b0-content, 2026-12-08): makes the next 10 new cards easier or harder when a row starts watching. Never
  // throws, returns fast (a job does the work). Left out = nothing changes.
  nextCards?: { adjust(userId: string, way: 'easier' | 'harder'): Promise<void> };
  now?: () => Date;
};

export function createKaiNotices(deps: NoticeDeps): KaiNotices {
  const clock = () => (deps.now ? deps.now() : new Date());
  // A row just moved to 'watching': the next 10 cards change (easy = harder, hard = easier). Never fails the answer.
  const adjust = async (row: NoticeRow, moved: boolean) => {
    if (moved) await deps.nextCards?.adjust(row.userId, row.kind === 'easy' ? 'harder' : 'easier').catch(() => {});
    return moved;
  };
  const quiet = (now: Date) => ({ countFrom: now, quietUntil: new Date(now.getTime() + QUIET_MS) });
  const scripts = async (userId: string) => {
    const l = await deps.languages(userId).catch(() => ({ learningLanguage: '', nativeLanguage: '' }));
    return Promise.all([deps.script(l.learningLanguage), deps.script(l.nativeLanguage)]);
  };

  // From when the swipes are read. Watching: the cards after the yes. Else: after the last notice and its quiet time,
  // and never older than 14 days (a first notice too: old swipes, of an older build or other words, say nothing).
  const since = (latest: NoticeRow | null, now: Date): Date => {
    if (latest?.state === 'watching') return latest.countFrom;
    return new Date(Math.max(now.getTime() - MAX_AGE_MS, latest?.countFrom.getTime() ?? 0, latest?.quietUntil?.getTime() ?? 0));
  };

  async function check(userId: string): Promise<void> {
    const now = clock();
    const latest = await deps.store.latest(userId);
    if (latest?.state === 'changing') {
      // The plan change ended: Kai tells. It failed: the plan is as it was, Kai says nothing and waits 7 days.
      const change: PlanChange | null = latest.planChangeId && deps.planChanges ? await deps.planChanges.get(userId, latest.planChangeId) : null;
      // Flow 2: a failed change is told too (the learner said yes and waits for it).
      if (change?.state === 'done' || (latest.flow === 2 && change?.state === 'failed')) await deps.store.move(latest.id, 'changing', 'ready', {}, now);
      else if (change?.state !== 'working') await deps.store.move(latest.id, 'changing', 'closed', quiet(now), now);
      return;
    }
    const action = decide(latest, await deps.store.swipes(userId, since(latest, now)), now);
    if (action.do === 'ask') await deps.store.open({ userId, kind: action.kind, countFrom: action.countFrom }, now);
    // The watch ended. Kai spoke a few days ago at most: quiet for 7 days, with the sign still there or gone (build 18).
    if (action.do === 'done' || action.do === 'forget') await deps.store.move(latest!.id, 'watching', 'closed', quiet(now), now);
    if (action.do === 'askChange') await deps.store.askChange?.(latest!, now);
    if (action.do === 'change') {
      const facts = deps.planChanges ? await deps.planChanges.facts(userId) : null;
      // No plan, or no deck that can still change: there is nothing to do. Kai says nothing and waits 7 days.
      if (!facts || facts.canChange === 0 || facts.limitReached) return void (await deps.store.move(latest!.id, 'watching', 'closed', quiet(now), now));
      if (facts.working) return; // the learner's own change runs: the next check tries again
      const changeId = await deps.store.startChange(latest!, REQUEST[action.kind], now);
      if (changeId) await deps.planChanges!.start(changeId);
    }
  }

  // The card of a plan change: its lines, in both languages, and the shape of the Kai chat.
  async function card(userId: string, row: NoticeRow, learning: Script, native: Script) {
    const change = row.planChangeId && deps.planChanges ? await deps.planChanges.get(userId, row.planChangeId) : null;
    const summary = change?.summary ?? { added: [], harder: [], changed: [], removed: [] };
    const changed = changedLines(row.kind, summary, learning);
    const under = changedLines(row.kind, summary, native);
    return { change, summary, changed, under };
  }

  // Flow 2 (round 4): tell, ask, or the card after a yes.
  async function current2(userId: string, row: NoticeRow): Promise<NoticeOut | null> {
    const now = clock();
    if (row.step === 2 && row.state === 'open' && (row.shows ?? 0) >= MAX_SHOWS) {
      await deps.store.move(row.id, 'open', 'closed', quiet(now), now); // opened 3 times, never answered: a no
      return null;
    }
    const [learning, native] = await scripts(userId);
    const base = { id: row.id, kind: row.kind, step: row.step };
    // Batch 0: too hard is a question (part 'ask', the app waits for yes or no); too easy only tells.
    if (row.step === 1) return { ...base, part: row.kind === 'hard' ? 'ask' : 'tell', ...flow2Lines(row.kind, 'tell', learning, native) };
    if (row.state === 'open') return { ...base, part: 'ask', ...flow2Lines(row.kind, 'ask', learning, native) };
    const { change, summary, changed, under } = await card(userId, row, learning, native);
    if (change?.state === 'failed') return { ...base, part: 'changed', ...flow2Lines(row.kind, 'failed', learning, native), planChanged: { state: 'failed', added: [], harder: 0, changed: 0, removed: [] } };
    return {
      ...base,
      part: 'changed',
      ...flow2Lines(row.kind, 'changed', learning, native),
      changed,
      ...(under.join('\n') !== changed.join('\n') ? { changedTranslations: under } : {}),
      planChanged: { state: 'done', added: summary.added, harder: summary.harder.length, changed: summary.changed.length, removed: summary.removed },
    };
  }

  // Flow 2, step 1 opened: Kai watches the next 20 words from now. A second time changes nothing.
  // Too hard (batch 0) waits for its answer: seeing it starts nothing.
  const watch = async (row: NoticeRow, now: Date) => (row.step === 1 && row.kind === 'easy' ? adjust(row, await deps.store.move(row.id, 'open', 'watching', { countFrom: now, flow: 2 }, now)) : false);

  return {
    check,
    async current(userId, flow = 1) {
      await check(userId);
      const row = await deps.store.latest(userId);
      if (!row || (row.state !== 'open' && row.state !== 'ready')) return null;
      if (flow === 2) return current2(userId, row);
      if (row.flow === 2) return null; // a message of flow 2: an older app cannot show it
      const [learning, native] = await scripts(userId);
      const said = noticeLines(row.kind, row.step, learning, native);
      const base = { id: row.id, kind: row.kind, step: row.step, lines: said.lines };
      if (row.step === 1) return { ...base, options: said.options };
      const { summary, changed, under } = await card(userId, row, learning, native);
      return {
        ...base,
        changed,
        ...(under.join('\n') !== changed.join('\n') ? { changedTranslations: under } : {}),
        planChanged: { state: 'done', added: summary.added, harder: summary.harder.length, changed: summary.changed.length, removed: summary.removed },
      };
    },
    async answer(userId, id, key) {
      const row = await deps.store.get(userId, id);
      if (!row) return 'not_found';
      const now = clock();
      // Yes: Kai watches the next 20 words, counted from now. No: the count starts again and Kai is quiet for 7 days.
      const moved = row.step === 1 && (key === 'yes' ? await adjust(row, await deps.store.move(id, 'open', 'watching', { countFrom: now }, now)) : await deps.store.move(id, 'open', 'closed', quiet(now), now));
      if (!moved) return 'closed';
      const [learning, native] = await scripts(userId);
      return { lines: noticeLines(row.kind, 1, learning, native)[key] };
    },
    async seen(userId, id) {
      const row = await deps.store.get(userId, id);
      if (!row) return false;
      const now = clock();
      if (row.step === 2) await deps.store.move(id, 'ready', 'closed', quiet(now), now); // seen twice: the second one changes nothing
      // Round 4, flow 2. Old apps send `seen` only for step 2 (the card), so these never reach them.
      if (row.step === 1 && row.state === 'open') await watch(row, now);
      if (row.step === 2 && row.state === 'open' && row.flow === 2) await deps.store.shown?.(id, now);
      return true;
    },
    async reply(userId, id, key) {
      const row = await deps.store.get(userId, id);
      if (!row) return 'not_found';
      const now = clock();
      // Batch 0, too hard: yes = Kai watches and the next 10 cards are easier; no = nothing changes, quiet for 7 days.
      if (row.step === 1 && row.kind === 'hard' && key !== 'ok') {
        if (row.state !== 'open') return 'closed';
        const [learning, native] = await scripts(userId);
        const yes = key === 'yes';
        const moved = yes ? await adjust(row, await deps.store.move(id, 'open', 'watching', { countFrom: now, flow: 2 }, now)) : await deps.store.move(id, 'open', 'closed', { ...quiet(now), flow: 2 }, now);
        return moved ? { lines: [line(yes ? 'noticeHardNextDone' : 'noticeHardNextKeep', learning, native)] } : 'closed';
      }
      if (key === 'ok') {
        if (row.step !== 1 || row.kind === 'hard') return 'closed'; // too hard is a question: yes or no
        if (row.state === 'open') await watch(row, now);
        return { lines: [] };
      }
      if (row.step !== 2 || row.state !== 'open' || row.flow !== 2) return 'closed';
      const [learning, native] = await scripts(userId);
      const say = (k: string) => [line(k, learning, native)];
      if (key === 'no') return (await deps.store.move(id, 'open', 'closed', quiet(now), now)) ? { lines: say('noticeKeep') } : 'closed';
      // Yes: the same job as "Change my plan". Nothing that can change (or the learner's own change runs): Kai says so, quiet for 7 days.
      const facts = deps.planChanges ? await deps.planChanges.facts(userId) : null;
      const changeId = facts && facts.canChange > 0 && !facts.limitReached && !facts.working ? await deps.store.startChange(row, REQUEST[row.kind], now, 'open') : null;
      if (changeId) {
        await deps.planChanges!.start(changeId);
        return { lines: say('noticeChanging'), planChange: { id: changeId, state: 'working' } };
      }
      return (await deps.store.move(id, 'open', 'closed', quiet(now), now)) ? { lines: say('noticeNoChange') } : 'closed';
    },
    async said(userId, id) {
      const row = await deps.store.get(userId, id);
      if (!row || (row.state !== 'open' && row.state !== 'watching')) return null;
      const [learning] = await scripts(userId);
      const part: Part = row.step === 1 ? 'tell' : 'ask';
      if (row.step === 2 && row.flow !== 2) return null;
      return flow2Lines(row.kind, part, learning, learning).lines.map((l) => l.text).join('\n');
    },
    async typed(userId, id) {
      const row = await deps.store.get(userId, id);
      if (!row) return;
      const now = clock();
      if (row.step === 1 && row.state === 'open' && row.kind === 'hard') await deps.store.move(id, 'open', 'closed', { ...quiet(now), flow: 2 }, now); // too hard: the text is the answer, nothing changes
      if (row.step === 1 && row.state === 'open') await watch(row, now); // the watch goes on
      if (row.step === 2 && row.state === 'open' && row.flow === 2) await deps.store.move(id, 'open', 'closed', quiet(now), now); // the text is the answer
    },
  };
}
